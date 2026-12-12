import type { SupabaseClient } from '@supabase/supabase-js'
import { fetchAllRows } from '@/lib/supabase/fetchAllRows'
import type { AdResultRow } from './adInsights'

const AD_RESULT_COLUMNS =
  'day, ad_account_id, ad_id, ad_name, spend, impressions, clicks, link_clicks, conversations, deep_conversations, meta_orders, engagements'

// One row per ad per day, from the stg_ad_results view (migration 0021).
// The view is service-role only, so pass the service client.
export async function loadAdResults(supabase: SupabaseClient): Promise<AdResultRow[]> {
  return fetchAllRows<AdResultRow>(supabase, 'stg_ad_results', AD_RESULT_COLUMNS, 'day', 'ad_id')
}
