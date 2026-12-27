import type { SupabaseClient } from '@supabase/supabase-js'
import { fetchAllRows } from '@/lib/supabase/fetchAllRows'
import { getAdResults, getLineFacts, getOrderFacts } from '@/lib/reports/cachedReports'
import { listRepayments } from '@/lib/expenses/repayments'
import { bankTiming } from '@/lib/statements/paidBy'
import { previousMonthKey } from '@/lib/statements/monthKey'
import { normalizeKey } from '@/lib/analytics/nameGrouping'
import { PACKAGING_PER_ITEM, type MonthFacts, type MonthReport } from './monthReport'

type ExpenseRow = { id: string; amount: number; amount_usd: number | null; expense_date: string; paid_by: string | null; paid_to: string | null; note: string | null; category: { name: string } | null }

export type ClosingStart = { facts: MonthFacts; rate: number; salary: number; adsPaidBy: string; packaging: number }

const AD = /\b(ads?|meta|instagram|facebook|boosts?)\b/i
const SALARY = 'Salary & Wages'
const FALLBACK_RATE = 152
const MISSING_TABLE = ['42P01', 'PGRST205']

export const isAdCost = (row: { category: { name: string } | null; paid_to: string | null; note: string | null }) =>
  row.category?.name === 'Marketing & Advertising' && AD.test(`${row.paid_to ?? ''} ${row.note ?? ''}`)

export const darazOrderNumber = (month: string) => `DARAZ-${month}`

// What the app knows about a month, and what to fill the form with. Service
// role: call only after requireUser().
export async function loadClosingStart(supabase: SupabaseClient, month: string): Promise<ClosingStart> {
  const before = previousMonthKey(month)
  const [orders, lines, ads, expenses, repayments, opening, target, lastReport] = await Promise.all([
    getOrderFacts(),
    getLineFacts(),
    getAdResults(),
    fetchAllRows<ExpenseRow>(supabase, 'expenses', 'id, amount, amount_usd, expense_date, paid_by, paid_to, note, category:expense_categories(name)', 'expense_date'),
    listRepayments(),
    supabase.from('monthly_statements').select('closing_balance').eq('month', before).maybeSingle(),
    supabase.from('sales_targets').select('amount').lte('month', month).order('month', { ascending: false }).limit(1).maybeSingle(),
    supabase.from('month_reports').select('month, figures').lt('month', month).order('month', { ascending: false }).limit(1).maybeSingle(),
  ])
  for (const { error } of [opening, target, lastReport]) {
    // Migrations 0024 to 0026 can reach the database after the app does.
    if (error && !MISSING_TABLE.includes(error.code)) throw new Error(`Failed to load the month: ${error.message}`)
  }

  const last = lastReport.data?.figures as MonthReport | undefined

  const inMonth = (day: string | null, key = month) => day !== null && String(day).slice(0, 7) === key
  const mine = orders.filter((o) => inMonth(o.order_day))
  const sold = mine.filter((o) => o.is_revenue)
  const revenue = (rows: typeof orders) => rows.reduce((sum, o) => sum + Number(o.net_revenue ?? 0), 0)
  const items = lines.filter((l) => l.is_revenue && inMonth(l.order_day))
  const count = (rows: typeof lines) => rows.reduce((sum, l) => sum + Number(l.qty ?? 0), 0)
  const best = new Map<string, { name: string; units: number }>()
  for (const l of items) {
    const name = l.product_name?.trim() || 'Unnamed product'
    const entry = best.get(normalizeKey(name)) ?? { name, units: 0 }
    entry.units += Number(l.qty ?? 0)
    best.set(normalizeKey(name), entry)
  }

  const timing = bankTiming(expenses, repayments)
  const recent = [...expenses].filter((e) => e.expense_date.slice(0, 7) <= month).reverse()
  const costs = expenses.filter((e) => inMonth(e.expense_date))
  const lastDollar = recent.find((e) => e.amount_usd)
  const lastSalary = recent.find((e) => e.category?.name === SALARY && e.expense_date.slice(0, 7) >= previousMonthKey(before))
  const lastAd = recent.find(isAdCost)

  return {
    facts: {
      month,
      website: revenue(sold.filter((o) => o.channel === 'website')),
      staff: revenue(sold.filter((o) => o.channel === 'staff')),
      outside: revenue(sold.filter((o) => o.channel !== 'website' && o.channel !== 'staff')),
      orders: sold.length,
      units: count(items),
      best: [...best.values()].sort((a, b) => b.units - a.units || a.name.localeCompare(b.name)).slice(0, 5),
      cancelled: mine.filter((o) => o.blanxer_status === 'Cancelled').length,
      returned: mine.filter((o) => o.blanxer_status === 'Returned').length,
      productCost: items.reduce((sum, l) => sum + Number(l.line_cost ?? 0), 0),
      unitsWithoutCost: count(items.filter((l) => l.line_cost === null)),
      metaSpend: Math.round(ads.filter((a) => inMonth(a.day)).reduce((sum, a) => sum + Number(a.spend ?? 0), 0) * 100) / 100,
      costs: costs.map((e) => ({ what: [e.paid_to?.trim() || e.category?.name || 'Expense', e.note?.trim()].filter(Boolean).join(': '), amount: Number(e.amount), paidBy: e.paid_by, isAd: isAdCost(e), isCancelled: e.category?.name === 'Courier & Logistics' && /cancel/i.test(e.note ?? '') })),
      paidBack: timing.paidBack.get(month) ?? 0,
      owed: timing.owed.reduce((sum, o) => sum + o.amount, 0),
      opening: opening.data ? Number(opening.data.closing_balance) : null,
      lastRevenue: revenue(orders.filter((o) => o.is_revenue && inMonth(o.order_day, before))),
      lastProfit: lastReport.data?.month === before ? (last?.running.profit ?? null) : null,
      target: Number(target.data?.amount ?? 0) || null,
      darazEntered: mine.some((o) => o.order_number === darazOrderNumber(month)),
    },
    rate: lastDollar ? Math.round((Number(lastDollar.amount) / Number(lastDollar.amount_usd)) * 100) / 100 : FALLBACK_RATE,
    // Offered only when this month has none yet.
    salary: lastSalary && !costs.some((e) => e.category?.name === SALARY) ? Number(lastSalary.amount) : 0,
    adsPaidBy: lastAd?.paid_by?.trim() ?? '',
    // Whatever the last closed month used.
    packaging: last?.running.packagingPerItem ?? PACKAGING_PER_ITEM,
  }
}
