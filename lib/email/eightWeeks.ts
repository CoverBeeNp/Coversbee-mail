import type { SupabaseClient } from '@supabase/supabase-js'
import { COMEBACK_DAILY_LIMIT, COMEBACK_GAP_DAYS, COMEBACK_TEMPLATES } from '@/lib/customers/comebackText'
import { hasUnsubscribed } from '@/lib/customers/unsubscribed'
import { orderPhones } from '@/lib/offers/offers'
import type { OrderItem } from '@/lib/types'
import { nepalToday } from '@/lib/nepalTime'
import { fetchAllRows } from '@/lib/supabase/fetchAllRows'
import type { OrderRow } from './automaticEmails'

export const COMEBACK_WEEKS = 8
// How long after its day an email can still go out, so a full day or a paused
// mailbox doesn't lose it.
export const LATE_DAYS = 7
const DAY_MS = 24 * 60 * 60 * 1000

type Contact = { email: string | null; phone: string | null }
type LaterOrder = { customer_id: string | null; created_at: string; customers: Contact | null }

// One person can be saved as two customers, so an order counts as theirs when
// the record, the address or the phone number is the same.
function keysOf(customerId: string | null, contact: Contact | null): string[] {
  const email = contact?.email?.trim().toLowerCase()
  const phone = contact?.phone?.replace(/\D/g, '').slice(-10)
  return [customerId, email, phone].filter((key): key is string => Boolean(key))
}

// left: how many more may go out today, with the ones staff send.
export type EightWeeks = { orders: OrderRow[]; left: number }

// Delivered orders placed 8 weeks ago whose customer hasn't ordered since, in
// any state. Only ones that reach 8 weeks after the email was turned on.
export async function dueEightWeeks(supabase: SupabaseClient, onSince: string, now: Date): Promise<EightWeeks> {
  const age = COMEBACK_WEEKS * 7 * DAY_MS
  const from = new Date(Math.max(Date.parse(onSince), now.getTime() - LATE_DAYS * DAY_MS) - age).toISOString()
  const until = new Date(now.getTime() - age).toISOString()
  const { data, error } = await supabase
    .from('orders')
    .select('id, blanxer_order_number, parsed_items, total, address, customer_id, created_at, customers!inner(name, email, phone, subscribed_to_marketing)')
    .eq('blanxer_status', 'Delivered')
    .eq('customers.subscribed_to_marketing', true)
    .gte('created_at', from)
    .lte('created_at', until)
    .not('customers.email', 'is', null)
    .order('created_at', { ascending: true })
    .limit(200)
  if (error) throw new Error(`Couldn't read who ordered ${COMEBACK_WEEKS} weeks ago: ${error.message}`)
  const orders = (data as unknown as (OrderRow & { created_at: string; customers: Contact })[]).filter((order) => order.customers.email?.trim())
  if (orders.length === 0) return { orders: [], left: 0 }

  const since = new Date(now.getTime() - COMEBACK_GAP_DAYS * DAY_MS).toISOString()
  const [later, taken, recent] = await Promise.all([
    fetchAllRows<LaterOrder>(supabase, 'orders', 'id, customer_id, created_at, customers(email, phone)', 'created_at', 'id', from),
    supabase.from('order_offers').select('order_id').in('order_id', orders.map((order) => order.id)).eq('template', 'eight_weeks'),
    supabase.from('email_log').select('customer_id, sent_at').in('template_used', COMEBACK_TEMPLATES).eq('status', 'sent').gte('sent_at', since),
  ])
  if (taken.error || recent.error) throw new Error(`Couldn't check who was already emailed: ${(taken.error ?? recent.error)!.message}`)

  const lastOrder = new Map<string, number>()
  for (const order of later) for (const key of keysOf(order.customer_id, order.customers)) lastOrder.set(key, Math.max(lastOrder.get(key) ?? 0, Date.parse(order.created_at)))
  const done = new Set(taken.data.map((row) => row.order_id))
  const emailed = new Set(recent.data.map((row) => row.customer_id))
  const today = nepalToday(now)
  const left = COMEBACK_DAILY_LIMIT - recent.data.filter((row) => nepalToday(new Date(row.sent_at)) === today).length

  if (left <= 0) return { orders: [], left: 0 }

  const due: OrderRow[] = []
  for (const order of orders) {
    if (done.has(order.id) || emailed.has(order.customer_id)) continue
    if (keysOf(order.customer_id, order.customers).some((key) => (lastOrder.get(key) ?? 0) > Date.parse(order.created_at))) continue
    if (await hasUnsubscribed(supabase, order.customers.email)) continue
    due.push(order)
  }
  return { orders: due, left }
}

// The phone the customer last bought for, from older orders when the latest had
// only things that fit any phone. Empty when none is on record.
export async function lastPhones(supabase: SupabaseClient, customerId: string): Promise<string[]> {
  const { data, error } = await supabase.from('orders').select('parsed_items').eq('customer_id', customerId).order('created_at', { ascending: false }).limit(20)
  if (error) throw new Error(`Couldn't read the customer's phone: ${error.message}`)
  for (const { parsed_items } of data as { parsed_items: OrderItem[] | null }[]) {
    const phones = orderPhones((parsed_items ?? []).map((item) => ({ variant: item.variant ?? null })))
    if (phones.length > 0) return phones
  }
  return []
}
