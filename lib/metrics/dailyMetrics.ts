import type { SupabaseClient } from '@supabase/supabase-js'
import { fetchAllRows } from '@/lib/supabase/fetchAllRows'
import { toCsv } from '@/lib/csv'
import type { MonthlySummary } from '@/lib/analytics/monthly'
import type { Database } from '@/lib/database.types'

type DailyMetricsRow = Database['public']['Views']['daily_metrics']['Row']

// The daily_metrics view (migrations 0017, 0019 to 0021), one row per Nepal day. Column
// meanings are in docs/data-model.md.
export const DAILY_METRIC_COLUMNS = [
  'day',
  'orders',
  'cancelled_orders',
  'returned_orders',
  'revenue',
  'units',
  'average_order_value',
  'product_cost',
  'gross_profit',
  'lines_without_cost',
  'new_customers',
  'returning_orders',
  'expenses',
  'ad_spend',
  'ad_impressions',
  'ad_clicks',
  'ad_link_clicks',
  'ad_currency',
  'website_orders',
  'website_revenue',
  'staff_orders',
  'staff_revenue',
  'ad_conversations',
  'ad_meta_orders',
] as const satisfies readonly (keyof DailyMetricsRow)[]

type DailyMetricColumn = (typeof DAILY_METRIC_COLUMNS)[number]
export type DailyMetric = Pick<DailyMetricsRow, DailyMetricColumn>

export async function loadDailyMetrics(supabase: SupabaseClient): Promise<DailyMetric[]> {
  return fetchAllRows<DailyMetric>(supabase, 'daily_metrics', DAILY_METRIC_COLUMNS.join(', '), 'day', null)
}

export function dailyMetricsCsv(rows: DailyMetric[]): string {
  return toCsv(
    [...DAILY_METRIC_COLUMNS],
    rows.map((row) => DAILY_METRIC_COLUMNS.map((column) => row[column] ?? ''))
  )
}

// Monthly totals worked out from daily_metrics, in the shape the Data page's
// charts use. A month counts once it has an order or an expense, as before.
// Months are Nepal months, since daily_metrics days are Nepal days.
export type MonthFromDaily = MonthlySummary

type DayForMonth = Pick<DailyMetric, 'day' | 'orders' | 'cancelled_orders' | 'returned_orders' | 'revenue' | 'expenses' | 'units'>

export function monthlyFromDaily(rows: DayForMonth[]): MonthFromDaily[] {
  const byMonth = new Map<string, MonthFromDaily>()
  for (const row of rows) {
    const hasOrders = Number(row.orders ?? 0) + Number(row.cancelled_orders ?? 0) + Number(row.returned_orders ?? 0) > 0
    const expenses = Number(row.expenses ?? 0)
    if (!hasOrders && expenses === 0) continue
    const key = String(row.day).slice(0, 7)
    const month = byMonth.get(key) ?? { month: key, revenue: 0, expenses: 0, profit: 0, unitsSold: 0 }
    month.revenue += Number(row.revenue ?? 0)
    month.expenses += expenses
    month.unitsSold += Number(row.units ?? 0)
    month.profit = month.revenue - month.expenses
    byMonth.set(key, month)
  }
  return [...byMonth.values()].sort((a, b) => a.month.localeCompare(b.month))
}

export function nepalToday(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kathmandu', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
}

// The same figures day by day, for ranges too short to show by month. `month`
// holds the whole date, and quiet days stay in so the days are evenly spaced.
export function dailySummaries(rows: DayForMonth[]): MonthFromDaily[] {
  return rows
    .map((row) => {
      const revenue = Number(row.revenue ?? 0)
      const expenses = Number(row.expenses ?? 0)
      return { month: String(row.day).slice(0, 10), revenue, expenses, profit: revenue - expenses, unitsSold: Number(row.units ?? 0) }
    })
    .sort((a, b) => a.month.localeCompare(b.month))
}

// The first day of the current month in Nepal, as YYYY-MM-DD.
export function nepalMonthStart(now: Date): string {
  return `${nepalToday(now).slice(0, 7)}-01`
}

// Revenue, expenses and profit for the current Nepal month, from
// daily_metrics rows rather than from every order.
export function monthToDate(rows: DayForMonth[], now: Date): MonthFromDaily {
  const start = nepalMonthStart(now)
  const thisMonth = rows.filter((row) => String(row.day) >= start)
  return monthlyFromDaily(thisMonth)[0] ?? { month: start.slice(0, 7), revenue: 0, expenses: 0, profit: 0, unitsSold: 0 }
}
