import type { SupabaseClient } from '@supabase/supabase-js'
import { fetchAllRows } from '@/lib/supabase/fetchAllRows'
import { toCsv } from '@/lib/csv'

// The daily_metrics view (migration 0017), one row per Nepal day. Column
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
] as const

export type DailyMetricColumn = (typeof DAILY_METRIC_COLUMNS)[number]
export type DailyMetric = Record<DailyMetricColumn, string | number | null>

export async function loadDailyMetrics(supabase: SupabaseClient): Promise<DailyMetric[]> {
  return fetchAllRows<DailyMetric>(supabase, 'daily_metrics', DAILY_METRIC_COLUMNS.join(', '), 'day', null)
}

export function dailyMetricsCsv(rows: DailyMetric[]): string {
  return toCsv(
    [...DAILY_METRIC_COLUMNS],
    rows.map((row) => DAILY_METRIC_COLUMNS.map((column) => row[column] ?? ''))
  )
}
