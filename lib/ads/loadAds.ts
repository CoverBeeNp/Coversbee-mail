import type { SupabaseClient } from '@supabase/supabase-js'
import { fetchAllRows } from '@/lib/supabase/fetchAllRows'
import type { AdResultRow } from './adInsights'
import type { AudienceRow } from './audience'

const AD_RESULT_COLUMNS =
  'day, ad_account_id, ad_id, ad_name, spend, impressions, clicks, link_clicks, conversations, deep_conversations, meta_orders, engagements'

// One row per ad per day, from the stg_ad_results view (migration 0021).
// The view is service-role only, so pass the service client.
export async function loadAdResults(supabase: SupabaseClient): Promise<AdResultRow[]> {
  return fetchAllRows<AdResultRow>(supabase, 'stg_ad_results', AD_RESULT_COLUMNS, 'day', 'ad_id')
}

const AUDIENCE_COLUMNS = 'day, product_name, gender, age, spend, impressions, conversations, deep_conversations, meta_orders'

// One row per day, case design, gender and age band (migration 0022).
export async function loadAudience(supabase: SupabaseClient): Promise<AudienceRow[]> {
  return fetchAllRows<AudienceRow>(supabase, 'ad_audience_by_product', AUDIENCE_COLUMNS, 'row_key', null)
}

export type AdDesign = { ad_id: string; caption: string | null; product_name: string | null; matched_by: string }

// Each boost's caption and the case design it names, if any (migration 0022).
export async function loadAdDesigns(supabase: SupabaseClient): Promise<AdDesign[]> {
  return fetchAllRows<AdDesign>(supabase, 'stg_ads', 'ad_id, caption, product_name, matched_by', 'ad_id', null)
}
