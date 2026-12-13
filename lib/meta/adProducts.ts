import type { SupabaseClient } from '@supabase/supabase-js'
import { fetchAllRows } from '@/lib/supabase/fetchAllRows'
import { buildDesigns, captionOf, matchCaption } from '@/lib/ads/matchProduct'

const UPSERT_BATCH = 500

// Links every boost in meta_ads to the case design its caption names, using
// the designs that have sold (revenue order lines), and saves the result in
// meta_ad_products. Run after each Meta sync, so new captions and newly sold
// designs are picked up.
export async function refreshAdProducts(supabase: SupabaseClient, now: Date): Promise<{ ads: number; matched: number }> {
  const [ads, lines] = await Promise.all([
    fetchAllRows<{ ad_id: string; name: string | null; caption: string | null }>(supabase, 'meta_ads', 'ad_id, name, caption', 'ad_id', null),
    fetchAllRows<{ product_name: string | null; qty: number | null; is_revenue: boolean | null }>(
      supabase,
      'stg_order_items',
      'product_name, qty, is_revenue',
      'order_id',
      'line_number'
    ),
  ])
  const designs = buildDesigns(lines.filter((line) => line.is_revenue))

  const rows = ads.map((ad) => {
    const match = matchCaption(captionOf(ad), designs)
    return { ad_id: ad.ad_id, product_name: match.productName, matched_by: match.matchedBy, matched_at: now.toISOString() }
  })
  for (let i = 0; i < rows.length; i += UPSERT_BATCH) {
    const { error } = await supabase.from('meta_ad_products').upsert(rows.slice(i, i + UPSERT_BATCH), { onConflict: 'ad_id' })
    if (error) throw new Error(`Failed to save boost designs: ${error.message}`)
  }
  return { ads: rows.length, matched: rows.filter((row) => row.product_name !== null).length }
}
