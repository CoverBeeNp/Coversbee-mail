import type { SupabaseClient } from '@supabase/supabase-js'
import { listBlanxerProducts } from '@/lib/blanxer/client'

// Saves every Blanxer product, with its stock per variant, whole in
// raw_blanxer_products (migration 0023). All rows from one read share the
// same fetched_at, and the views use only the latest read, so a product
// removed from Blanxer drops out rather than keeping old stock.
export async function syncBlanxerProducts(
  supabase: SupabaseClient,
  token: string,
  storeId: string,
  now: Date
): Promise<number> {
  const products = await listBlanxerProducts(token, storeId)
  if (products.length === 0) return 0
  const rows = products.map((product) => ({
    blanxer_product_id: product._id,
    name: typeof product.name === 'string' ? product.name : null,
    payload: product,
    fetched_at: now.toISOString(),
  }))
  const { error } = await supabase.from('raw_blanxer_products').upsert(rows, { onConflict: 'blanxer_product_id' })
  if (error) throw new Error(`Failed to save Blanxer products: ${error.message}`)
  return rows.length
}
