import type { SupabaseClient } from '@supabase/supabase-js'
import { fetchAllRows } from '@/lib/supabase/fetchAllRows'
import { getAdResults, getLineFacts, getOrderFacts } from '@/lib/reports/cachedReports'
import { listRepayments } from '@/lib/expenses/repayments'
import { bankTiming, isAdCost, isBusinessPayer, otherPayers, sumOwed } from '@/lib/statements/paidBy'
import { previousMonthKey } from '@/lib/statements/monthKey'
import { normalizeKey } from '@/lib/analytics/nameGrouping'
import { PACKAGING_PER_ITEM, type MonthFacts, type MonthReport } from './monthReport'

type ExpenseRow = { id: string; amount: number; amount_usd: number | null; expense_date: string; paid_by: string | null; paid_to: string | null; note: string | null; category: { name: string } | null }

export type ClosingStart = { facts: MonthFacts; lastRate: number | null; salary: number; adsPaidBy: string; packaging: number; people: string[]; notes: string }

const SALARY = 'Salary & Wages'
const MISSING_TABLE = ['42P01', 'PGRST205']

export const darazOrderNumber = (month: string) => `DARAZ-${month}`

// Who was paid and for what, once when both say the same.
function costName(e: ExpenseRow): string {
  const paidTo = e.paid_to?.trim() || e.category?.name || 'Expense'
  const note = e.note?.trim()
  return note && normalizeKey(note) !== normalizeKey(paidTo) ? `${paidTo}: ${note}` : paidTo
}

// What the app knows about a month, and what to fill the form with. Service
// role: call only after requireUser().
export async function loadClosingStart(supabase: SupabaseClient, month: string): Promise<ClosingStart> {
  const before = previousMonthKey(month)
  const [orders, lines, ads, expenses, repayments, opening, target, lastReport, saved] = await Promise.all([
    getOrderFacts(),
    getLineFacts(),
    getAdResults(),
    fetchAllRows<ExpenseRow>(supabase, 'expenses', 'id, amount, amount_usd, expense_date, paid_by, paid_to, note, category:expense_categories(name)', 'expense_date'),
    listRepayments(),
    supabase.from('monthly_statements').select('closing_balance').eq('month', before).maybeSingle(),
    supabase.from('sales_targets').select('amount').lte('month', month).order('month', { ascending: false }).limit(1).maybeSingle(),
    supabase.from('month_reports').select('month, figures').lt('month', month).order('month', { ascending: false }).limit(1).maybeSingle(),
    supabase.from('monthly_statements').select('*').eq('month', month).maybeSingle(),
  ])
  for (const { error } of [opening, target, lastReport, saved]) {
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

  const timing = bankTiming(expenses.map((e) => ({ ...e, isAd: isAdCost(e) })), repayments, month)
  const marked = new Set(repayments.map((r) => r.expenseId))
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
      costs: costs.map((e) => ({ what: costName(e), amount: Number(e.amount), amountUsd: e.amount_usd === null ? null : Number(e.amount_usd), paidBy: e.paid_by, isAd: isAdCost(e), paidBack: isAdCost(e) && marked.has(e.id) && !isBusinessPayer(e.paid_by), isCancelled: e.category?.name === 'Courier & Logistics' && /cancel/i.test(e.note ?? '') })),
      paidBack: timing.paidBack.get(month) ?? 0,
      adsOwed: timing.adsOwedAt(month),
      owed: timing.owed,
      opening: opening.data ? Number(opening.data.closing_balance) - sumOwed(timing.adsOwedAt(before)) : null,
      lastRevenue: revenue(orders.filter((o) => o.is_revenue && inMonth(o.order_day, before))),
      lastProfit: lastReport.data?.month === before ? (last?.running.profit ?? null) : null,
      target: Number(target.data?.amount ?? 0) || null,
      darazEntered: mine.some((o) => o.order_number === darazOrderNumber(month)),
    },
    // Only a hint: the rate changes, so staff type each month's own.
    lastRate: lastDollar ? Math.round((Number(lastDollar.amount) / Number(lastDollar.amount_usd)) * 100) / 100 : null,
    // Offered only when this month has none yet.
    salary: lastSalary && !costs.some((e) => e.category?.name === SALARY) ? Number(lastSalary.amount) : 0,
    adsPaidBy: lastAd?.paid_by?.trim() ?? '',
    // Whatever the last closed month used.
    packaging: last?.running.packagingPerItem ?? PACKAGING_PER_ITEM,
    // Written on the month's statement before it was closed.
    notes: saved.data?.notes ?? '',
    people: otherPayers(expenses.map((e) => e.paid_by)),
  }
}
