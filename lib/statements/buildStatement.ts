import { nepalMonth } from '@/lib/nepalTime'
import type { SupabaseClient } from '@supabase/supabase-js'
import { fetchAllRows } from '@/lib/supabase/fetchAllRows'
import { monthlySummary } from '@/lib/analytics/monthly'
import { profitMarginPercent } from '@/lib/analytics/margin'
import { productPerformance } from '@/lib/analytics/products'
import { colorPerformance } from '@/lib/analytics/colorPerformance'
import { deviceModelPerformance } from '@/lib/analytics/deviceModels'
import { expenseBreakdown } from '@/lib/analytics/expenseBreakdown'
import { nepalToday } from '@/lib/nepalTime'
import { lastDayOf, previousMonthKey } from './monthKey'

export type StatementOrder = {
  status: string
  total: number | null
  delivery_charge: number | null
  created_at: string
  parsed_items: { name: string; color: string | null; variant: string | null; qty: number; lineTotal: number }[] | null
}
export type StatementExpense = { amount: number; expense_date: string; category: { name: string } | null }

// A month's statement, worked out from every order and expense. `adding` holds
// what closing the month is about to record with it.
export async function buildStatement(
  supabase: SupabaseClient,
  month: string,
  closingBalance: number,
  returnAmount: number,
  adding: { orders: StatementOrder[]; expenses: StatementExpense[] } = { orders: [], expenses: [] }
) {
  const { data: before, error: beforeError } = await supabase
    .from('monthly_statements')
    .select('closing_balance')
    .eq('month', previousMonthKey(month))
    .maybeSingle()
  if (beforeError) throw beforeError

  const [savedOrders, savedExpenses] = await Promise.all([
    fetchAllRows<StatementOrder>(supabase, 'orders', 'status:blanxer_status, total, delivery_charge, created_at, parsed_items', 'created_at'),
    fetchAllRows<StatementExpense>(supabase, 'expenses', 'amount, expense_date, category:expense_categories(name)', 'expense_date'),
  ])

  const loadedOrders = [...savedOrders, ...adding.orders]
  const allExpenses = [...savedExpenses, ...adding.expenses]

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
    .filter((o) => nepalMonth(o.created_at) === month)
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

  return {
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
  }
}
