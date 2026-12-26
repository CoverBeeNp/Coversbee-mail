import { unstable_cache } from 'next/cache'
import { createServiceClient } from '@/lib/supabase/server'
import { fetchAllRows } from '@/lib/supabase/fetchAllRows'
import { loadDailyMetrics, type DailyMetric } from '@/lib/metrics/dailyMetrics'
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
const VERSION = 'v1'

function nepalToday(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kathmandu', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
}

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
  return async () => unpackRows<T>(await read(nepalToday()))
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

export type ReportExpense = { amount: number; expense_date: string; category: { name: string } | null }

export const getReportOrders = savedRows<ReportOrder>('orders', ['orders'], () =>
  fetchAllRows<ReportOrder>(
    createServiceClient(),
    'orders',
    'id, blanxer_order_number, customer_id, delivered_at, total, delivery_charge, status:blanxer_status, created_at, parsed_items',
    'created_at'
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
