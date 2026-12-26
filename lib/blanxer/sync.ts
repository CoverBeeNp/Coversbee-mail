import type { SupabaseClient } from '@supabase/supabase-js'
import { exchangeBlanxerApiKey, listBlanxerOrders, getBlanxerOrderDetail } from '@/lib/blanxer/client'
import { mapBlanxerOrder } from '@/lib/blanxer/mapOrder'
import { monthWindows } from '@/lib/blanxer/dateWindows'
import { saveOrder } from '@/lib/orders/saveOrder'
import { needsRawCopy, saveRawOrders, toRawRow, type RawOrderRow, type StoredRawOrder } from '@/lib/blanxer/rawOrders'
import { fetchAllRows } from '@/lib/supabase/fetchAllRows'
import { syncBlanxerProducts } from '@/lib/blanxer/products'
import type { BlanxerOrderListItem } from '@/lib/blanxer/types'

// Before the store's first Blanxer order, so the whole history is always read.
const HISTORY_START = '2025-01-01T00:00:00.000Z'
const LIST_BATCH_SIZE = 5
const DETAIL_BATCH_SIZE = 5

export type SyncResult = {
  listed: number
  imported: number
  updated: number
  remaining: number
  // Older orders still waiting for their raw copy (raw_blanxer_orders).
  rawRemaining: number
  // Older orders whose raw copy was saved on this run.
  rawSaved: number
  // Products whose stock was read (raw_blanxer_products).
  products: number
  errors: string[]
  complete: boolean
}

type StoredOrder = { blanxer_id: string | null; blanxer_updated_at: string | null }

function isUnchanged(item: BlanxerOrderListItem, stored: StoredOrder | undefined): boolean {
  if (!stored?.blanxer_updated_at || !item.updated_at) return false
  return new Date(stored.blanxer_updated_at).getTime() === new Date(item.updated_at).getTime()
}

// Makes this project match Blanxer. Listing the full history is cheap, so every
// sync compares every order and fetches details only for those that changed.
// Nothing is ever deleted: an order missing from Blanxer stays here.
//
// Every detail fetched is also kept whole in raw_blanxer_orders. Orders whose
// copy is missing or stale are fetched afterwards, in a pass that writes only
// that copy and never touches `orders`, so they can't hold back real changes.
//
// `deadline` lets a caller with a time limit stop early. Unfinished orders are
// still marked as changed, so the next run picks them up.
export async function syncFromBlanxer(
  supabase: SupabaseClient,
  apiKey: string,
  options: { now: Date; deadline?: number }
): Promise<SyncResult> {
  const { token, storeId } = await exchangeBlanxerApiKey(apiKey)
  const errors: string[] = []

  const windows = monthWindows(HISTORY_START, options.now.toISOString())
  const listed: BlanxerOrderListItem[] = []
  let listFailed = false
  for (let i = 0; i < windows.length; i += LIST_BATCH_SIZE) {
    const batch = windows.slice(i, i + LIST_BATCH_SIZE)
    const pages = await Promise.allSettled(batch.map((w) => listBlanxerOrders(token, storeId, w.from, w.to)))
    pages.forEach((page, index) => {
      if (page.status === 'fulfilled') listed.push(...page.value)
      else {
        listFailed = true
        errors.push(`Window ${batch[index].from}: ${(page.reason as Error).message}`)
      }
    })
  }

  const stored = await fetchAllRows<StoredOrder>(supabase, 'orders', 'id, blanxer_id, blanxer_updated_at', 'created_at')
  const storedById = new Map(stored.map((row) => [row.blanxer_id, row]))
  // Raw copies are extra: if their table can't be read (say migration 0016
  // isn't applied yet), orders still sync and the problem is reported.
  let rawById: Map<string, StoredRawOrder> | null = null
  try {
    const storedRaw = await fetchAllRows<StoredRawOrder>(
      supabase,
      'raw_blanxer_orders',
      'id, blanxer_id, blanxer_updated_at',
      'list_created_at'
    )
    rawById = new Map(storedRaw.map((row) => [row.blanxer_id, row]))
  } catch (err) {
    errors.push((err as Error).message)
  }

  // New orders first, so a time limit can't hold them back behind updates.
  const changed = listed
    .filter((item) => !isUnchanged(item, storedById.get(item._id)))
    .sort((a, b) => Number(storedById.has(a._id)) - Number(storedById.has(b._id)))

  let imported = 0
  let updated = 0
  let processed = 0

  for (let i = 0; i < changed.length; i += DETAIL_BATCH_SIZE) {
    if (options.deadline && Date.now() > options.deadline) break
    const batch = changed.slice(i, i + DETAIL_BATCH_SIZE)
    const details = await Promise.allSettled(batch.map((item) => getBlanxerOrderDetail(token, storeId, item._id)))

    if (rawById) {
      const rawRows: RawOrderRow[] = []
      details.forEach((detail, index) => {
        if (detail.status === 'fulfilled') rawRows.push(toRawRow(batch[index], detail.value, options.now))
      })
      try {
        await saveRawOrders(supabase, rawRows)
      } catch (err) {
        errors.push((err as Error).message)
      }
    }

    // Details are fetched in parallel, but saved one at a time so two orders
    // from one new customer can't both create that customer.
    for (const [index, detail] of details.entries()) {
      const item = batch[index]
      processed++
      if (detail.status === 'rejected') {
        errors.push(`Order #${item.order_number}: ${(detail.reason as Error).message}`)
        continue
      }
      try {
        const result = await saveOrder(supabase, mapBlanxerOrder(detail.value, item.created_at))
        if (result === 'inserted') imported++
        else updated++
      } catch (err) {
        errors.push(`Order #${item.order_number}: ${(err as Error).message}`)
      }
    }
  }

  const remaining = changed.length - processed
  const complete = !listFailed && remaining === 0 && errors.length === 0
  if (complete) {
    const { error } = await supabase
      .from('blanxer_sync_state')
      .update({ last_synced_at: options.now.toISOString() })
      .eq('id', true)
    if (error) errors.push(`Failed to record the sync time: ${error.message}`)
  }

  // Raw copies only. Orders are already correct, so this pass doesn't affect
  // `complete`: a failure here is reported and retried on the next sync.
  const changedIds = new Set(changed.map((item) => item._id))
  const rawOnly = rawById
    ? listed.filter((item) => !changedIds.has(item._id) && needsRawCopy(item, rawById.get(item._id)))
    : []
  let rawProcessed = 0
  let rawSaved = 0
  for (let i = 0; i < rawOnly.length; i += DETAIL_BATCH_SIZE) {
    if (options.deadline && Date.now() > options.deadline) break
    const batch = rawOnly.slice(i, i + DETAIL_BATCH_SIZE)
    const details = await Promise.allSettled(batch.map((item) => getBlanxerOrderDetail(token, storeId, item._id)))
    const rawRows: RawOrderRow[] = []
    details.forEach((detail, index) => {
      const item = batch[index]
      if (detail.status === 'fulfilled') rawRows.push(toRawRow(item, detail.value, options.now))
      else errors.push(`Raw copy of order #${item.order_number}: ${(detail.reason as Error).message}`)
    })
    rawProcessed += batch.length
    try {
      await saveRawOrders(supabase, rawRows)
      rawSaved += rawRows.length
    } catch (err) {
      errors.push((err as Error).message)
    }
  }

  // Stock for restock suggestions: one request, read on every sync.
  let products = 0
  try {
    products = await syncBlanxerProducts(supabase, token, storeId, options.now)
  } catch (err) {
    errors.push(`Product stock: ${(err as Error).message}`)
  }

  return {
    listed: listed.length,
    imported,
    updated,
    remaining,
    rawRemaining: rawOnly.length - rawProcessed,
    rawSaved,
    products,
    errors,
    complete,
  }
}
