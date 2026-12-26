'use server'

import { createServiceClient } from '@/lib/supabase/server'
import { requireUser } from '@/lib/auth/requireUser'
import { fetchAllRows } from '@/lib/supabase/fetchAllRows'
import { monthlySummary } from '@/lib/analytics/monthly'
import { profitMarginPercent } from '@/lib/analytics/margin'
import { productPerformance, type ProductPerformance } from '@/lib/analytics/products'
import { colorPerformance, type ColorPerformance } from '@/lib/analytics/colorPerformance'
import { deviceModelPerformance, type DeviceModelPerformance } from '@/lib/analytics/deviceModels'
import { expenseBreakdown, type ExpenseBreakdownRow } from '@/lib/analytics/expenseBreakdown'
import { nepalToday } from '@/lib/metrics/dailyMetrics'
import { lastDayOf, nextMonthKey, previousMonthKey } from './monthKey'

export type StatementSummary = {
  month: string
  revenue: number
  expenses: number
  profit: number
  marginPercent: number
  closingBalance: number
  returnAmount: number
  generatedAt: string
}

export type MonthlyStatement = StatementSummary & {
  prevMonthRevenue: number | null
  prevMonthProfit: number | null
  openingBalance: number | null
  balanceAsOf: string
  categoryBreakdown: ExpenseBreakdownRow[]
  topProducts: ProductPerformance[]
  topColors: ColorPerformance[]
  topDeviceModels: DeviceModelPerformance[]
}

type StatementRow = {
  month: string
  revenue: number
  expenses: number
  profit: number
  margin_percent: number
  prev_month_revenue: number | null
  prev_month_profit: number | null
  opening_balance: number | null
  closing_balance: number
  balance_as_of: string
  return_amount: number
  category_breakdown: ExpenseBreakdownRow[]
  top_products: ProductPerformance[]
  top_colors: ColorPerformance[]
  top_device_models: DeviceModelPerformance[]
  generated_at: string
}

function fromRow(row: StatementRow): MonthlyStatement {
  return {
    month: row.month,
    revenue: row.revenue,
    expenses: row.expenses,
    profit: row.profit,
    marginPercent: row.margin_percent,
    prevMonthRevenue: row.prev_month_revenue,
    prevMonthProfit: row.prev_month_profit,
    openingBalance: row.opening_balance,
    closingBalance: row.closing_balance,
    balanceAsOf: row.balance_as_of,
    returnAmount: row.return_amount,
    categoryBreakdown: row.category_breakdown,
    topProducts: row.top_products,
    topColors: row.top_colors,
    topDeviceModels: row.top_device_models,
    generatedAt: row.generated_at,
  }
}

const SUMMARY_COLUMNS = 'month, revenue, expenses, profit, margin_percent, closing_balance, return_amount, generated_at'
const FULL_COLUMNS =
  'month, revenue, expenses, profit, margin_percent, prev_month_revenue, prev_month_profit, opening_balance, closing_balance, balance_as_of, return_amount, category_breakdown, top_products, top_colors, top_device_models, generated_at'

export async function listStatements(): Promise<StatementSummary[]> {
  await requireUser()
  const supabase = createServiceClient()
  const { data, error } = await supabase.from('monthly_statements').select(SUMMARY_COLUMNS).order('month', { ascending: false })
  if (error) throw error
  return (data as unknown as StatementRow[]).map((row) => ({
    month: row.month,
    revenue: row.revenue,
    expenses: row.expenses,
    profit: row.profit,
    marginPercent: row.margin_percent,
    closingBalance: row.closing_balance,
    returnAmount: row.return_amount,
    generatedAt: row.generated_at,
  }))
}

export async function getStatement(month: string): Promise<MonthlyStatement | null> {
  await requireUser()
  const supabase = createServiceClient()
  const { data, error } = await supabase.from('monthly_statements').select(FULL_COLUMNS).eq('month', month).maybeSingle()
  if (error) throw error
  return data ? fromRow(data as unknown as StatementRow) : null
}

export async function deleteStatement(month: string): Promise<void> {
  await requireUser()
  const supabase = createServiceClient()
  const { error } = await supabase.from('monthly_statements').delete().eq('month', month)
  if (error) throw error
}

type OrderRow = {
  status: string
  total: number | null
  delivery_charge: number | null
  created_at: string
  parsed_items: { name: string; color: string | null; variant: string | null; qty: number; lineTotal: number }[] | null
}
type ExpenseRow = { amount: number; expense_date: string; category: { name: string } | null }

// Saves the bank balance at the end of a month. The first time, it also locks
// that month's statement. After that only the balance changes: the statement's
// own figures stay as they were. Returns a message for staff, or null when saved.
export async function saveMonthEndBalance(month: string, balance: number, returnAmount = 0): Promise<string | null> {
  await requireUser()
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return 'Pick a month.'
  if (month >= nepalToday(new Date()).slice(0, 7)) return "That month hasn't ended yet."
  if (typeof balance !== 'number' || !Number.isFinite(balance)) return 'Enter the balance as a number.'
  if (typeof returnAmount !== 'number' || !Number.isFinite(returnAmount) || returnAmount < 0) return "The return amount can't be below zero."

  const supabase = createServiceClient()
  const { data: updated, error } = await supabase.from('monthly_statements').update({ closing_balance: balance }).eq('month', month).select('month')
  if (error) return `Couldn't save: ${error.message}`
  if (updated.length === 0) await createStatement(supabase, month, balance, returnAmount)

  // The next month starts from this balance.
  const { error: nextError } = await supabase.from('monthly_statements').update({ opening_balance: balance }).eq('month', nextMonthKey(month))
  return nextError ? `Saved, but the next month's opening balance wasn't updated: ${nextError.message}` : null
}

async function createStatement(supabase: ReturnType<typeof createServiceClient>, month: string, closingBalance: number, returnAmount: number): Promise<void> {
  const { data: before, error: beforeError } = await supabase
    .from('monthly_statements')
    .select('closing_balance')
    .eq('month', previousMonthKey(month))
    .maybeSingle()
  if (beforeError) throw beforeError

  const [loadedOrders, allExpenses] = await Promise.all([
    fetchAllRows<OrderRow>(supabase, 'orders', 'status:blanxer_status, total, delivery_charge, created_at, parsed_items', 'created_at'),
    fetchAllRows<ExpenseRow>(supabase, 'expenses', 'amount, expense_date, category:expense_categories(name)', 'expense_date'),
  ])

  // By Nepal day, as daily_metrics counts, so a statement agrees with the Data page.
  const allOrders = loadedOrders.map((o) => ({ ...o, created_at: nepalToday(new Date(o.created_at)) }))

  const monthly = monthlySummary(
    // Delivery charge is money collected on the customer's behalf for the
    // courier, not revenue this store earned — Blanxer's own dashboard
    // excludes it, so revenue here is order total net of that charge.
    allOrders.map((o) => ({
      total: (o.total ?? 0) - (o.delivery_charge ?? 0),
      status: o.status,
      createdAt: o.created_at,
      parsedItems: o.parsed_items ?? [],
    })),
    allExpenses.map((e) => ({ amount: e.amount, expenseDate: e.expense_date }))
  )
  const current = monthly.find((m) => m.month === month)
  const revenue = current?.revenue ?? 0
  // Offer/return amounts aren't logged as regular expenses, so staff can
  // fold one in by hand at generation time — it's added on top of whatever
  // the expenses table already recorded for the month.
  const expenses = (current?.expenses ?? 0) + returnAmount
  const profit = revenue - expenses

  const previous = monthly.find((m) => m.month === previousMonthKey(month))

  const monthOrders = allOrders
    .filter((o) => o.created_at.slice(0, 7) === month)
    .map((o) => ({ status: o.status, parsedItems: o.parsed_items ?? [] }))
  const monthExpenses = allExpenses.filter((e) => e.expense_date.slice(0, 7) === month)

  const marginPercent = profitMarginPercent(revenue, profit)
  const categoryBreakdown = expenseBreakdown(
    monthExpenses.map((e) => ({ categoryName: e.category?.name ?? 'Uncategorized', amount: e.amount }))
  )
  if (returnAmount > 0) {
    categoryBreakdown.push({ categoryName: 'Offer/return adjustment', total: returnAmount })
    categoryBreakdown.sort((a, b) => b.total - a.total)
  }
  const topProducts = productPerformance(monthOrders).slice(0, 5)
  const topColors = colorPerformance(monthOrders).slice(0, 5)
  const topDeviceModels = deviceModelPerformance(monthOrders).slice(0, 5)

  const { error: insertError } = await supabase
    .from('monthly_statements')
    .insert({
      month,
      revenue,
      expenses,
      profit,
      margin_percent: marginPercent,
      prev_month_revenue: previous?.revenue ?? null,
      prev_month_profit: previous?.profit ?? null,
      opening_balance: before?.closing_balance ?? null,
      closing_balance: closingBalance,
      balance_as_of: `${lastDayOf(month)}T12:00:00Z`,
      return_amount: returnAmount,
      category_breakdown: categoryBreakdown,
      top_products: topProducts,
      top_colors: topColors,
      top_device_models: topDeviceModels,
    })
  if (insertError) throw insertError
}
