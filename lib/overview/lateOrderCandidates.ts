import type { SupabaseClient } from '@supabase/supabase-js'
import { LATE_AFTER_DAYS } from '@/lib/analytics/deliverySpeed'

export type LateOrderCandidate = {
  id: string
  blanxer_order_number: string | null
  customer_id: string | null
  // The app's workflow status. Null means the order has no order page.
  workflow_status: string | null
  delivered_at: string | null
  status: string | null
  created_at: string
}

const DAY_MS = 24 * 60 * 60 * 1000

// Only the orders that can be late: still open in Blanxer and older than
// LATE_AFTER_DAYS. lateOrders() (lib/analytics/deliverySpeed.ts) still makes
// the final call, so Today and the Data page apply the same rule.
export async function loadLateOrderCandidates(supabase: SupabaseClient, now: Date): Promise<LateOrderCandidate[]> {
  const before = new Date(now.getTime() - LATE_AFTER_DAYS * DAY_MS).toISOString()
  const { data, error } = await supabase
    .from('orders')
    .select('id, blanxer_order_number, customer_id, workflow_status:status, delivered_at, status:blanxer_status, created_at')
    .not('blanxer_status', 'is', null)
    .not('blanxer_status', 'in', '("Delivered","Cancelled","Returned")')
    .lt('created_at', before)
    .order('created_at', { ascending: true })
  if (error) throw new Error(`Failed to load open orders: ${error.message}`)
  return (data ?? []) as LateOrderCandidate[]
}
