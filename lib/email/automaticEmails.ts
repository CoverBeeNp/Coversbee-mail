import type { SupabaseClient } from '@supabase/supabase-js'
import type { OrderItem } from '@/lib/types'
import { MISSING_TABLE, claimOffer, itemsToOffer, loadOfferStock } from '@/lib/offers/orderOffer'
import type { OfferTemplate } from '@/lib/offers/offers'
import { hasUnsubscribed } from '@/lib/customers/unsubscribed'
import { isZohoBlock, sendingPaused } from '@/lib/zoho/block'
import { sendEmail } from '@/lib/zoho/client'
import { renderReceivedEmail, renderTransactionalEmail } from '@/lib/zoho/templates'

// Zoho blocks bursts, so each run sends a few with a pause between them. The
// rest go out on the next run.
export const MAX_PER_RUN = 8
const GAP_MS = 2000
const HOUR_MS = 60 * 60 * 1000
// Older news than this isn't worth sending by itself. Staff can still send the
// Delivered email by hand.
const MAX_AGE_MS: Record<OfferTemplate, number> = { received: 12 * HOUR_MS, delivered: 72 * HOUR_MS }

export type AutomaticResult = { sent: number; failed: number; paused: boolean }

type OrderRow = {
  id: string
  blanxer_order_number: string | null
  parsed_items: OrderItem[] | null
  total: number | null
  address: string | null
  customer_id: string
  customers: { name: string | null; email: string }
}

async function dueOrders(supabase: SupabaseClient, template: OfferTemplate, onSince: string, now: Date): Promise<OrderRow[]> {
  const from = new Date(Math.max(Date.parse(onSince), now.getTime() - MAX_AGE_MS[template])).toISOString()
  const time = template === 'received' ? 'created_at' : 'delivered_at'
  let query = supabase
    .from('orders')
    .select('id, blanxer_order_number, parsed_items, total, address, customer_id, customers!inner(name, email)')
    .eq('status', template)
    .gte(time, from)
    .not('customers.email', 'is', null)
  // Nothing can be added to an order that has left.
  query = template === 'received' ? query.is('dispatched_at', null) : query.eq('blanxer_status', 'Delivered')
  const { data, error } = await query.order(time, { ascending: true }).limit(200)
  if (error) throw new Error(`Couldn't read the orders to email: ${error.message}`)
  const orders = data as unknown as OrderRow[]
  if (orders.length === 0) return []

  const ids = orders.map((order) => order.id)
  const [sent, taken] = await Promise.all([
    supabase.from('email_log').select('order_id').in('order_id', ids).eq('template_used', template).eq('status', 'sent'),
    supabase.from('order_offers').select('order_id').in('order_id', ids).eq('template', template),
  ])
  if (sent.error || taken.error) throw new Error(`Couldn't check who was already emailed: ${(sent.error ?? taken.error)!.message}`)
  const done = new Set([...sent.data, ...taken.data].map((row) => row.order_id))
  return orders.filter((order) => !done.has(order.id) && order.customers.email.trim() !== '')
}

// Sends the emails that are turned on and due. An order is claimed before its
// email goes out, so it is tried once: a failure shows in the Email log.
export async function sendAutomaticEmails(
  supabase: SupabaseClient,
  options: { now: Date; deadline: number; wait?: (ms: number) => Promise<void> }
): Promise<AutomaticResult> {
  const { now, deadline, wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)) } = options
  const result: AutomaticResult = { sent: 0, failed: 0, paused: false }
  const settings = await supabase.from('automatic_emails').select('template, on_since').not('on_since', 'is', null)
  if (settings.error) {
    if (MISSING_TABLE.includes(settings.error.code)) return result
    throw new Error(`Couldn't read which emails are on: ${settings.error.message}`)
  }
  if (settings.data.length === 0) return result
  if (await sendingPaused(supabase, now)) return { ...result, paused: true }

  // Received first: its offer ends soonest.
  const on = [...settings.data].sort((a, b) => b.template.localeCompare(a.template)) as { template: OfferTemplate; on_since: string }[]
  const queue = (await Promise.all(on.map(async ({ template, on_since }) => (await dueOrders(supabase, template, on_since, now)).map((order) => ({ template, order }))))).flat()
  if (queue.length === 0) return result

  const stock = await loadOfferStock(supabase, now)
  for (const { template, order } of queue.slice(0, MAX_PER_RUN)) {
    if (Date.now() > deadline) break
    if (result.sent + result.failed > 0) await wait(GAP_MS)
    const items = !(await hasUnsubscribed(supabase, order.customers.email)) ? itemsToOffer(template, stock, order.parsed_items ?? []) : []
    const claimed = await claimOffer(supabase, template, { id: order.id, customerId: order.customer_id }, items, now)
    if (!claimed) continue

    const log = { order_id: order.id, customer_id: order.customer_id, type: 'transactional', template_used: template }
    const details = {
      blanxerOrderNumber: order.blanxer_order_number,
      items: order.parsed_items ?? [],
      total: order.total,
      customerName: order.customers.name,
      address: order.address,
      customerId: order.customer_id,
      offer: items.length > 0 ? claimed : null,
    }
    try {
      const { subject, html } = template === 'received' ? renderReceivedEmail(details, now) : renderTransactionalEmail('delivered', details)
      const { messageId } = await sendEmail(supabase, { to: order.customers.email, subject, htmlBody: html })
      result.sent++
      await supabase.from('email_log').insert({ ...log, status: 'sent', zoho_message_id: messageId })
    } catch (err) {
      const message = (err as Error).message
      result.failed++
      await supabase.from('email_log').insert({ ...log, status: 'failed', error_message: message })
      // Every further try would lengthen the block.
      if (isZohoBlock(message)) return { ...result, paused: true }
    }
  }
  return result
}
