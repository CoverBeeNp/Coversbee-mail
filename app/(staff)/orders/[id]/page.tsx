'use client'
import { use, useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createBrowserClient } from '@/lib/supabase/client'
import { ORDER_STATUS_LABEL, blanxerStatusLabel, itemVariantLabel, type OrderItem, type OrderStatus } from '@/lib/types'
import { formatDate, formatNepalTime, formatRupees } from '@/lib/format'
import { suggestedEmail } from '@/lib/orders/suggestedEmail'
import { EMAILED_STATUSES, type EmailedStatus } from '@/lib/orders/orderEmails'
import { isRecentForEmail } from '@/lib/orders/unsentEmails'
import { OrderSteps } from '../../OrderSteps'


type OrderDetail = {
  id: string
  blanxer_order_number: string | null
  status: OrderStatus | null
  blanxer_status: string | null
  created_at: string
  total: number | null
  delivery_charge: number | null
  address: string | null
  tracking_url: string | null
  parsed_items: OrderItem[] | null
  customers: { name: string | null; email: string | null; phone: string | null } | null
}
type SentEmail = { id: string; template_used: string; status: 'sent' | 'failed'; error_message: string | null; sent_at: string }

function emailName(template: string): string {
  return ORDER_STATUS_LABEL[template as OrderStatus] ?? template
}

// Only web links: the address comes from Blanxer.
function isWebLink(url: string | null): url is string {
  return !!url && /^https?:\/\//i.test(url)
}

export default function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const router = useRouter()
  const [order, setOrder] = useState<OrderDetail | null>(null)
  const [emails, setEmails] = useState<SentEmail[]>([])
  const [recent, setRecent] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  // An email goes straight to the customer, so it's picked first and sent after a second click.
  const [picked, setPicked] = useState<EmailedStatus | null>(null)
  const [sending, setSending] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  const load = useCallback(async () => {
    const supabase = createBrowserClient()
    const [orderResult, emailResult] = await Promise.all([
      supabase
        .from('orders')
        .select('id, blanxer_order_number, status, blanxer_status, created_at, total, delivery_charge, address, tracking_url, parsed_items, customers(name, email, phone)')
        .eq('id', id)
        .single(),
      supabase
        .from('email_log')
        .select('id, template_used, status, error_message, sent_at')
        .eq('order_id', id)
        .order('sent_at', { ascending: false }),
    ])
    if (orderResult.error || !orderResult.data) {
      setLoadError(orderResult.error?.message ?? 'Order not found.')
      return
    }
    // Without the history, the page can't tell which email is due, so it says so.
    if (emailResult.error) {
      setLoadError(`Couldn't load the emails already sent: ${emailResult.error.message}`)
      return
    }
    setLoadError(null)
    setOrder(orderResult.data as unknown as OrderDetail)
    setEmails((emailResult.data ?? []) as SentEmail[])
    setRecent(isRecentForEmail(orderResult.data.created_at, new Date()))
  }, [id])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial data fetch on mount, not a render-triggered sync
    void load()
  }, [load])

  async function send(status: EmailedStatus) {
    setSending(true)
    setMessage(null)
    try {
      const res = await fetch('/api/send-transactional', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId: id, status }),
      })
      const body = await res.json()
      setMessage(
        body.ok
          ? { ok: true, text: `${ORDER_STATUS_LABEL[status]} email sent.` }
          : { ok: false, text: `The email wasn't sent: ${body.error}` }
      )
    } catch {
      setMessage({ ok: false, text: "Couldn't reach the server. Check the emails below before trying again, in case it went out." })
    }
    setPicked(null)
    setSending(false)
    await load()
    // Today and the order list count unsent emails, so drop their kept copies.
    router.refresh()
  }

  if (loadError) return <div className="page-narrow"><p role="alert" className="alert-error">{loadError}</p></div>
  if (!order) return <div className="page-narrow"><p role="status" className="text-muted">Loading order…</p></div>

  const customer = order.customers
  const items = order.parsed_items ?? []
  const sent = emails.filter((email) => email.status === 'sent').map((email) => email.template_used as OrderStatus)
  const suggested = order.status ? suggestedEmail(order.status, order.blanxer_status, sent, recent) : null
  const others = EMAILED_STATUSES.filter((status) => status !== suggested)

  return (
    <div className="page-narrow space-y-6">
      <div>
        <Link href="/orders" className="text-link text-sm">All orders</Link>
        <h1 className="mt-2 text-2xl font-bold text-ink">Order #{order.blanxer_order_number}</h1>
        <p className="mt-1 text-sm text-muted">
          Placed {formatDate(order.created_at)}. Blanxer says {blanxerStatusLabel(order.blanxer_status)}.
        </p>
      </div>

      {order.status && <OrderSteps status={order.status} blanxerStatus={order.blanxer_status} />}

      <div className="grid items-start gap-6 md:grid-cols-5">
        <div className="space-y-6 md:col-span-3">
          {order.status && (
            <section className="card">
              <h2 className="font-semibold text-ink">Email the customer</h2>
              {!customer?.email ? (
                <p className="mt-2 text-sm text-ink-soft">
                  There&rsquo;s no email address for this customer.{' '}
                  <Link className="text-link" href={`/customers?q=${encodeURIComponent(customer?.phone ?? customer?.name ?? '')}`}>Add one in Customers</Link>
                </p>
              ) : picked ? (
                <div className="mt-3">
                  <p className="text-sm text-ink-soft">
                    Send the <strong className="text-ink">{ORDER_STATUS_LABEL[picked]}</strong> email to {customer.email}? It goes out straight away
                    {picked !== order.status && <>, and the order moves to {ORDER_STATUS_LABEL[picked]}</>}.
                    {sent.includes(picked) && ' They have already had this one.'}
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button type="button" disabled={sending} onClick={() => send(picked)} className="btn-gold">
                      {sending ? 'Sending…' : 'Send email'}
                    </button>
                    <button type="button" disabled={sending} onClick={() => setPicked(null)} className="btn-outline">Don&rsquo;t send</button>
                  </div>
                </div>
              ) : (
                <>
                  {suggested ? (
                    <button type="button" onClick={() => { setMessage(null); setPicked(suggested) }} className="btn-gold mt-3">
                      Send {ORDER_STATUS_LABEL[suggested]} email
                    </button>
                  ) : (
                    <p className="mt-2 text-sm text-ink-soft">
                      {order.status === 'delivered' || order.status === 'cancelled' ? 'No email is due for this order.' : 'The Delivered email is due once Blanxer says the order has arrived.'}
                    </p>
                  )}
                  <details className="mt-4 text-sm">
                    <summary className="cursor-pointer text-muted hover:text-ink">Send a different email</summary>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {others.map((status) => (
                        <button key={status} type="button" onClick={() => { setMessage(null); setPicked(status) }} className="btn-outline">
                          {ORDER_STATUS_LABEL[status]}
                        </button>
                      ))}
                    </div>
                  </details>
                </>
              )}
              {message && <p role="status" className={`mt-3 text-sm font-medium ${message.ok ? 'text-positive' : 'text-negative'}`}>{message.text}</p>}

              {emails.length > 0 && (
                <ul className="mt-5 space-y-2 border-t border-line pt-4 text-sm">
                  {emails.map((email) => (
                    <li key={email.id} className="flex flex-wrap items-baseline justify-between gap-x-4">
                      <span className={email.status === 'sent' ? 'text-ink' : 'text-negative'}>
                        {emailName(email.template_used)} {email.status === 'sent' ? 'sent' : `failed: ${email.error_message ?? 'no reason given'}`}
                      </span>
                      <span className="text-muted">{formatNepalTime(email.sent_at)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          <section className="card">
            <h2 className="mb-2 font-semibold text-ink">Items</h2>
            <ul className="divide-y divide-line text-sm">
              {items.map((item, i) => (
                <li key={i} className="flex justify-between gap-4 py-2.5">
                  <span>
                    <span className="block font-medium text-ink">{item.name}</span>
                    <span className="text-muted">{[itemVariantLabel(item), `Qty ${item.qty}`].filter(Boolean).join(', ')}</span>
                  </span>
                  <span className="whitespace-nowrap tabular-nums text-ink">{formatRupees(item.lineTotal)}</span>
                </li>
              ))}
              {!!order.delivery_charge && (
                <li className="flex justify-between gap-4 py-2.5 text-ink-soft">
                  <span>Delivery</span>
                  <span className="tabular-nums">{formatRupees(order.delivery_charge)}</span>
                </li>
              )}
              <li className="flex justify-between gap-4 pt-3 text-base font-semibold text-ink">
                <span>Total</span>
                <span className="tabular-nums">{order.total != null ? formatRupees(order.total) : '—'}</span>
              </li>
            </ul>
          </section>
        </div>

        <section className="card text-sm md:col-span-2">
          <h2 className="font-semibold text-ink">{customer?.name ?? 'Unknown customer'}</h2>
          <dl className="mt-3 space-y-3">
            <div>
              <dt className="text-muted">Phone</dt>
              <dd>{customer?.phone ? <a className="text-link" href={`tel:${customer.phone}`}>{customer.phone}</a> : 'None on file'}</dd>
            </div>
            <div>
              <dt className="text-muted">Email</dt>
              <dd className="break-words text-ink">{customer?.email ?? 'None on file'}</dd>
            </div>
            {order.address && (
              <div>
                <dt className="text-muted">Address</dt>
                <dd className="text-ink">{order.address}</dd>
              </div>
            )}
            {isWebLink(order.tracking_url) && (
              <div>
                <dt className="text-muted">Courier</dt>
                <dd><a className="text-link" href={order.tracking_url} target="_blank" rel="noreferrer">Track parcel</a></dd>
              </div>
            )}
          </dl>
        </section>
      </div>
    </div>
  )
}
