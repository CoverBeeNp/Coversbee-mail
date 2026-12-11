import type { SupabaseClient } from '@supabase/supabase-js'
import type { BlanxerApiOrderDetail, BlanxerOrderListItem } from './types'

// Blanxer's full order detail, saved as received in raw_blanxer_orders
// (migration 0016). Views read fields from it; app code reads `orders`.
export type RawOrderRow = {
  blanxer_id: string
  order_number: string
  list_created_at: string
  blanxer_updated_at: string | null
  payload: BlanxerApiOrderDetail
  fetched_at: string
}

export type StoredRawOrder = { blanxer_id: string; blanxer_updated_at: string | null }

export function toRawRow(item: BlanxerOrderListItem, detail: BlanxerApiOrderDetail, now: Date): RawOrderRow {
  return {
    blanxer_id: item._id,
    order_number: String(item.order_number),
    list_created_at: item.created_at,
    blanxer_updated_at: item.updated_at ?? detail.updated_at ?? null,
    payload: detail,
    fetched_at: now.toISOString(),
  }
}

// True when the saved copy is missing or older than the listed order.
export function needsRawCopy(item: BlanxerOrderListItem, stored: StoredRawOrder | undefined): boolean {
  if (!stored) return true
  if (!stored.blanxer_updated_at || !item.updated_at) return true
  return new Date(stored.blanxer_updated_at).getTime() !== new Date(item.updated_at).getTime()
}

export async function saveRawOrders(supabase: SupabaseClient, rows: RawOrderRow[]): Promise<void> {
  if (rows.length === 0) return
  const { error } = await supabase.from('raw_blanxer_orders').upsert(rows, { onConflict: 'blanxer_id' })
  if (error) throw new Error(`Failed to save the raw Blanxer copy: ${error.message}`)
}
