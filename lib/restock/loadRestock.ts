import type { SupabaseClient } from '@supabase/supabase-js'
import { fetchAllRows } from '@/lib/supabase/fetchAllRows'
import { toRestockRow, type RestockRow, type RestockSettings } from './restock'

const COLUMNS =
  'product_id, product_name, variant_id, option_name, variant_position, price, cost_per_item, stock, units_7, units_30, units_90, last_sale_day, window_days, weekly_rate, weeks_left, order_qty, order_cost, status, trend'

// Every variant with its stock, sales speed and suggested order (migration
// 0023). Service-role only, so pass the service client.
export async function loadRestockRows(supabase: SupabaseClient): Promise<RestockRow[]> {
  const raw = await fetchAllRows<Record<string, unknown>>(supabase, 'restock_suggestions', COLUMNS, 'variant_id', null)
  return raw.map(toRestockRow)
}

// The weeks staff plan around, and when stock was last read from Blanxer.
export async function loadRestockInfo(supabase: SupabaseClient): Promise<{
  settings: RestockSettings
  stockReadAt: string | null
}> {
  const [settings, latest] = await Promise.all([
    supabase.from('restock_settings').select('lead_weeks, cover_weeks, safety_weeks').eq('id', true).single(),
    supabase.from('raw_blanxer_products').select('fetched_at').order('fetched_at', { ascending: false }).limit(1).maybeSingle(),
  ])
  if (settings.error) throw new Error(`Failed to load restock settings: ${settings.error.message}`)
  if (latest.error) throw new Error(`Failed to load the stock read time: ${latest.error.message}`)
  return {
    settings: {
      lead_weeks: Number(settings.data.lead_weeks),
      cover_weeks: Number(settings.data.cover_weeks),
      safety_weeks: Number(settings.data.safety_weeks),
    },
    stockReadAt: latest.data?.fetched_at ?? null,
  }
}
