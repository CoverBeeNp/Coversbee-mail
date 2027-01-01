import type { SupabaseClient } from '@supabase/supabase-js'
import type { OrderItem } from '@/lib/types'
import { MISSING_TABLE, claimOffer, itemsToOffer, loadComboStock, loadOfferStock } from '@/lib/offers/orderOffer'
import { OFFER_TEMPLATES, comboCases, type Combo, type OfferTemplate } from '@/lib/offers/offers'
import { hasUnsubscribed } from '@/lib/customers/unsubscribed'
import { isZohoBlock, sendingPaused } from '@/lib/zoho/block'
import { getAccessToken, sendEmail } from '@/lib/zoho/client'
import { renderEightWeeksEmail, renderReceivedEmail, renderTransactionalEmail } from '@/lib/zoho/templates'
import { dueEightWeeks, lastPhones } from './eightWeeks'

// Zoho publishes no number: it says its limit changes with the sender's
// reputation. In August 2026 it blocked this mailbox after about 10 emails in an
// hour, so the app stays under that. Emails staff send count too, and whatever
// doesn't fit goes out on a later run.
export const MAX_PER_RUN = 4
export const MAX_PER_HOUR = 8
export const MAX_PER_DAY = 25
const GAP_MS = 5000
const HOUR_MS = 60 * 60 * 1000

// How many the app may send now.
export function roomToSend(sentAt: string[], now: Date): number {
  const within = (hours: number) => sentAt.filter((at) => now.getTime() - Date.parse(at) < hours * HOUR_MS).length
  return Math.max(0, Math.min(MAX_PER_RUN, MAX_PER_HOUR - within(1), MAX_PER_DAY - within(24)))
}
// Older news than this isn't worth sending by itself. Staff can still send the
// Delivered email by hand.
type OrderTemplate = Exclude<OfferTemplate, 'eight_weeks'>
const MAX_AGE_MS: Record<OrderTemplate, number> = { received: 12 * HOUR_MS, delivered: 72 * HOUR_MS }

// errors: what went wrong before an email could be tried. Those orders wait for
// the next run.
export type AutomaticResult = { sent: number; failed: number; paused: boolean; errors: string[] }

export type OrderRow = {
  id: string
  blanxer_order_number: string | null
  parsed_items: OrderItem[] | null
  total: number | null
  address: string | null
  customer_id: string
  customers: { name: string | null; email: string }
}

async function dueOrders(supabase: SupabaseClient, template: OrderTemplate, onSince: string, now: Date): Promise<OrderRow[]> {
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
// email goes out, so it is tried once: a failure shows in the Email log. Only a
// Zoho block, which refuses the email for certain, lets it be tried again.
export async function sendAutomaticEmails(
  supabase: SupabaseClient,
  options: { now: Date; deadline: number; wait?: (ms: number) => Promise<void> }
): Promise<AutomaticResult> {
  const { now, deadline, wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)) } = options
  const result: AutomaticResult = { sent: 0, failed: 0, paused: false, errors: [] }
  const settings = await supabase.from('automatic_emails').select('template, on_since').not('on_since', 'is', null)
  if (settings.error) {
    if (MISSING_TABLE.includes(settings.error.code)) return result
    throw new Error(`Couldn't read which emails are on: ${settings.error.message}`)
  }
  if (settings.data.length === 0) return result
  if (await sendingPaused(supabase, now)) return { ...result, paused: true }

  const lately = await supabase.from('email_log').select('sent_at').eq('status', 'sent').gte('sent_at', new Date(now.getTime() - 24 * HOUR_MS).toISOString())
  if (lately.error) throw new Error(`Couldn't count the emails sent today: ${lately.error.message}`)
  const room = roomToSend(lately.data.map((row) => row.sent_at), now)
  if (room === 0) return result

  // Received first, since its offer ends soonest, and news about orders before
  // the come-back email.
  const rank = (row: { template: string }) => OFFER_TEMPLATES.indexOf(row.template as OfferTemplate)
  const on = [...settings.data].sort((a, b) => rank(a) - rank(b)) as { template: OfferTemplate; on_since: string }[]
  // A problem with one kind of email must not hold up the others.
  const orElse = async <T>(work: Promise<T>, fallback: T): Promise<T> => work.catch((err) => {
    result.errors.push((err as Error).message)
    return fallback
  })
  let comebacksLeft = 0
  const due = async (template: OfferTemplate, onSince: string) => {
    if (template !== 'eight_weeks') return dueOrders(supabase, template, onSince, now)
    const { orders, left } = await dueEightWeeks(supabase, onSince, now)
    comebacksLeft = left
    return orders
  }
  const queue = (await Promise.all(on.map(async ({ template, on_since }) => (await orElse(due(template, on_since), [])).map((order) => ({ template, order }))))).flat()
  if (queue.length === 0) return result

  // Fails here while Zoho is disconnected, before any order is claimed.
  await getAccessToken(supabase)
  const [stock, comboStock] = await Promise.all([
    queue.some((row) => row.template !== 'eight_weeks') ? orElse(loadOfferStock(supabase, now), null) : null,
    queue.some((row) => row.template === 'eight_weeks') ? orElse(loadComboStock(supabase, now), null) : null,
  ])
  // Goes past orders with nothing to send, so they don't take up the run.
  for (const { template, order } of queue) {
    if (Date.now() > deadline || result.sent + result.failed >= room) break
    if (template === 'eight_weeks' ? !comboStock || comebacksLeft <= 0 : !stock) continue
    const bought = (order.parsed_items ?? []).map((item) => ({ name: item.name, variant: item.variant ?? null }))
    const prepare = async () => {
      const combo: Combo | null = template === 'eight_weeks' ? comboCases(comboStock!.products, comboStock!.rows, bought, await lastPhones(supabase, order.customer_id), now) : null
      // With nothing to offer there is nothing to say, so it waits for stock.
      if (combo?.items.length === 0) return null
      if (result.sent + result.failed > 0) await wait(GAP_MS)
      const items = combo ? combo.items : template !== 'eight_weeks' && !(await hasUnsubscribed(supabase, order.customers.email)) ? itemsToOffer(template, stock!, order.parsed_items ?? []) : []
      const claimed = await claimOffer(supabase, template, { id: order.id, customerId: order.customer_id }, items, now)
      return claimed && { combo, items, claimed }
    }
    const ready = await orElse(prepare(), null)
    if (!ready) continue
    const { combo, items, claimed } = ready
    if (combo) comebacksLeft--

    const log = { order_id: order.id, customer_id: order.customer_id, type: template === 'eight_weeks' ? 'marketing' : 'transactional', template_used: template }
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
      const { subject, html } =
        combo ? renderEightWeeksEmail({ customerName: order.customers.name, customerId: order.customer_id, offer: claimed, isNew: combo.isNew, accessory: combo.accessory })
        : template === 'received' ? renderReceivedEmail(details, now)
        : renderTransactionalEmail('delivered', details)
      const { messageId } = await sendEmail(supabase, { to: order.customers.email, subject, htmlBody: html })
      result.sent++
      const { error } = await supabase.from('email_log').insert({ ...log, status: 'sent', zoho_message_id: messageId })
      // It won't go out twice, since the order stays claimed.
      if (error) result.errors.push(`An email was sent but not recorded: ${error.message}`)
    } catch (err) {
      const message = (err as Error).message
      result.failed++
      await supabase.from('email_log').insert({ ...log, status: 'failed', error_message: message })
      // Every further try would lengthen the block. This one was refused, so its
      // claim is given back and it goes out after the pause.
      if (isZohoBlock(message)) {
        await supabase.from('order_offers').delete().eq('order_id', order.id).eq('template', template)
        return { ...result, paused: true }
      }
    }
  }
  return result
}
