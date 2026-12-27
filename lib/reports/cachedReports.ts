import { unstable_cache } from 'next/cache'
import { createServiceClient } from '@/lib/supabase/server'
import { fetchAllRows } from '@/lib/supabase/fetchAllRows'
import { loadDailyMetrics, type DailyMetric } from '@/lib/metrics/dailyMetrics'
import { nepalToday } from '@/lib/nepalTime'
import { loadAdDesigns, loadAdResults, loadAudience } from '@/lib/ads/loadAds'
import { loadRestockRows } from '@/lib/restock/loadRestock'
import { packRows, unpackRows } from './packRows'
import { reportTag, type ReportSource } from './cacheTags'

// Report data kept ready between page loads, so opening a page doesn't rebuild
// it from every order. Syncs and staff edits drop the copies they affect
// (expireReports in ./cacheTags.ts).
//
// These read with the service role and don't check the login: call them only
// after requireUser(). Never keep customer names, phones or emails here.

// A safety net for changes made outside the app, such as in the Supabase
// dashboard: older copies are still shown once, and refreshed behind the page.
const REPORT_MAX_AGE_SECONDS = 15 * 60

// Change this when a saved list gains, loses or redefines a column: saved
// copies outlive a deployment.
const VERSION = 'v2'

function savedRows<T>(name: string, sources: ReportSource[], load: () => Promise<T[]>): () => Promise<T[]> {
  const read = unstable_cache(
    // The day is part of the key, because several views count back from today.
    async (day: string) => {
      void day
      return packRows(await load())
    },
    ['reports', VERSION, name],
    { tags: sources.map(reportTag), revalidate: REPORT_MAX_AGE_SECONDS }
  )
  return async () => unpackRows<T>(await read(nepalToday(new Date())))
}

type ParsedItem = { name: string; color: string | null; variant: string | null; qty: number; lineTotal: number }

export type ReportOrder = {
  id: string
  blanxer_order_number: string | null
  customer_id: string | null
  delivered_at: string | null
  total: number | null
  delivery_charge: number | null
  // Blanxer's status, which drives revenue.
  status: string
  created_at: string
  parsed_items: ParsedItem[] | null
}

// One row per order with the fields Blanxer adds (place, payment, channel), and
// no customer details.
export type OrderFact = {
  order_id: string
  order_number: string | null
  order_day: string | null
  created_at: string
  delivered_at: string | null
  customer_id: string | null
  blanxer_status: string
  is_revenue: boolean | null
  net_revenue: number | null
  channel: string | null
  city: string | null
  payment_method: string | null
}

export type LineFact = {
  order_id: string
  order_day: string | null
  blanxer_status: string
  is_revenue: boolean | null
  product_name: string | null
  color: string | null
  variant: string | null
  qty: number | null
  line_total: number | null
  line_cost: number | null
}

export type ReportExpense = { amount: number; expense_date: string; category: { name: string } | null }

export const getReportOrders = savedRows<ReportOrder>('orders', ['orders'], () =>
  fetchAllRows<ReportOrder>(
    createServiceClient(),
    'orders',
    'id, blanxer_order_number, customer_id, delivered_at, total, delivery_charge, status:blanxer_status, created_at, parsed_items',
    'created_at'
  )
)

export const getOrderFacts = savedRows<OrderFact>('order-facts', ['orders'], () =>
  fetchAllRows<OrderFact>(
    createServiceClient(),
    'stg_orders',
    'order_id, order_number, order_day, created_at, delivered_at, customer_id, blanxer_status, is_revenue, net_revenue, channel, city, payment_method',
    'created_at',
    'order_id'
  )
)

export const getLineFacts = savedRows<LineFact>('line-facts', ['orders'], () =>
  fetchAllRows<LineFact>(
    createServiceClient(),
    'stg_order_items',
    'order_id, order_day, blanxer_status, is_revenue, product_name, color, variant, qty, line_total, line_cost',
    'order_id',
    'line_number'
  )
)

export const getReportExpenses = savedRows<ReportExpense>('expenses', ['expenses'], () =>
  fetchAllRows<ReportExpense>(createServiceClient(), 'expenses', 'id, amount, expense_date, category:expense_categories(name)', 'expense_date')
)

export const getDailyMetrics = savedRows<DailyMetric>('daily-metrics', ['orders', 'expenses', 'ads'], () => loadDailyMetrics(createServiceClient()))

export const getAdResults = savedRows('ad-results', ['ads'], () => loadAdResults(createServiceClient()))
export const getAudience = savedRows('ad-audience', ['ads'], () => loadAudience(createServiceClient()))
export const getAdDesigns = savedRows('ad-designs', ['ads'], () => loadAdDesigns(createServiceClient()))

export const getRestockRows = savedRows('restock', ['orders', 'stock'], () => loadRestockRows(createServiceClient()))
