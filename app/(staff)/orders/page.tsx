'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { createBrowserClient } from '@/lib/supabase/client'
import { ORDER_STATUS_BADGE, ORDER_STATUS_LABEL, blanxerStatusLabel, type OrderStatus } from '@/lib/types'
import { formatDate, formatRupees } from '@/lib/format'
import { cleanSearchText, customerSearchFilter, orderSearchFilter } from '@/lib/orders/orderSearch'
import { UNSENT_EMAIL_DAYS, loadOrdersMissingEmail } from '@/lib/orders/unsentEmails'
import { ORDERS_SYNCED_EVENT } from './SyncBlanxerButton'

const ORDER_LIMIT = 50
// A search or filter looks through every tracked order, so it can return more.
const MATCH_LIMIT = 200
const CUSTOMER_MATCH_LIMIT = 100
const SEARCH_DELAY_MS = 300

const ORDER_STATUSES: OrderStatus[] = ['received', 'dispatched', 'out_for_delivery', 'delivered', 'cancelled']

type Order = {
  id: string
  blanxer_order_number: string | null
  status: OrderStatus
  blanxer_status: string | null
  total: number | null
  created_at: string
  customers: { name: string | null } | { name: string | null }[] | null
}

function customerName(order: Order): string | null {
  const customer = Array.isArray(order.customers) ? order.customers[0] : order.customers
  return customer?.name ?? null
}

// The filters live in the address, so Back from an order returns to the same
// list, and links from Today open it already filtered.
function setParam(name: string, value: string | null) {
  const params = new URLSearchParams(window.location.search)
  if ((params.get(name) ?? '') === (value ?? '')) return
  if (value) params.set(name, value)
  else params.delete(name)
  const query = params.toString()
  window.history.replaceState(null, '', query ? `/orders?${query}` : '/orders')
}

export default function OrdersPage() {
  const params = useSearchParams()
  const requestedStatus = params.get('status') as OrderStatus | null
  const statusFilter = requestedStatus && ORDER_STATUSES.includes(requestedStatus) ? requestedStatus : 'all'
  const unsentOnly = params.get('email') === 'unsent'
  const [search, setSearch] = useState(params.get('q') ?? '')
  const [orders, setOrders] = useState<Order[]>([])
  const [loaded, setLoaded] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)

  // Typing fires several loads. Only the latest one may update the list.
  const latestLoad = useRef(0)

  const load = useCallback(async () => {
    const loadId = ++latestLoad.current
    setParam('q', search.trim())
    const supabase = createBrowserClient()
    const text = cleanSearchText(search)
    try {
      let query = supabase
        .from('orders')
        .select('id, blanxer_order_number, status, blanxer_status, total, created_at, customers(name)')
        // Null status means not in the email workflow: historical and non-Blanxer
        // orders, which live on the finance pages.
        .not('status', 'is', null)
        .order('created_at', { ascending: false })
      if (statusFilter !== 'all') query = query.eq('status', statusFilter)
      if (unsentOnly) query = query.in('id', await loadOrdersMissingEmail(supabase, new Date()))
      if (text) {
        const { data: customers, error } = await supabase
          .from('customers')
          .select('id')
          .or(customerSearchFilter(text))
          .limit(CUSTOMER_MATCH_LIMIT)
        if (error) throw new Error(error.message)
        query = query.or(orderSearchFilter(text, (customers ?? []).map((c) => c.id)))
      }
      const filtering = text || statusFilter !== 'all' || unsentOnly
      const { data, error } = await query.limit(filtering ? MATCH_LIMIT : ORDER_LIMIT)
      if (error) throw new Error(error.message)
      if (loadId !== latestLoad.current) return
      setLoadError(null)
      setOrders((data ?? []) as unknown as Order[])
    } catch (err) {
      if (loadId !== latestLoad.current) return
      setLoadError((err as Error).message)
    }
    setLoaded(true)
  }, [search, statusFilter, unsentOnly])

  useEffect(() => {
    // Wait for typing to stop, but load a list that isn't being searched at once.
    const timer = window.setTimeout(load, search ? SEARCH_DELAY_MS : 0)
    window.addEventListener(ORDERS_SYNCED_EVENT, load)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener(ORDERS_SYNCED_EVENT, load)
    }
  }, [load, search])

  const filtering = search.trim() !== '' || statusFilter !== 'all' || unsentOnly

  return (
    <div className="page">
      <h1 className="text-2xl font-bold text-ink">Orders</h1>
      <p className="mt-1 text-sm text-muted">
        {filtering ? `Searching all orders, showing up to ${MATCH_LIMIT}.` : `The latest ${ORDER_LIMIT} orders. Search to find older ones.`}
      </p>

      <div className="my-5 flex flex-wrap items-center gap-3">
        <input
          type="search"
          aria-label="Search orders"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Order number, name, phone or email"
          className="field-input sm:w-80"
        />
        <div className="segments" role="group" aria-label="Order status">
          {(['all', ...ORDER_STATUSES] as const).map((status) => (
            <button
              key={status}
              type="button"
              aria-pressed={statusFilter === status}
              onClick={() => setParam('status', status === 'all' ? null : status)}
              className={`segment ${statusFilter === status ? 'segment-on' : ''}`}
            >
              {status === 'all' ? 'All' : ORDER_STATUS_LABEL[status]}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-sm text-ink-soft" title={`Orders from the last ${UNSENT_EMAIL_DAYS} days whose customer hasn't had the email for the current status. Received isn't counted`}>
          <input type="checkbox" className="size-4 accent-ink" checked={unsentOnly} onChange={(e) => setParam('email', e.target.checked ? 'unsent' : null)} />
          Email not sent
        </label>
      </div>

      {loadError && <p role="alert" className="alert-error mb-4">{loadError}</p>}

      {orders.length > 0 ? (
        <div className="table-shell">
          <table>
            <thead>
              <tr>
                <th>Order</th>
                <th>Customer</th>
                <th className="max-md:hidden">Status</th>
                <th className="max-md:hidden">Blanxer status</th>
                <th className="max-md:hidden">Placed</th>
                <th className="num">Total</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id} className="row-link">
                  <td>
                    <Link href={`/orders/${o.id}`} className="row-target font-semibold text-ink">#{o.blanxer_order_number}</Link>
                    <span className="block whitespace-nowrap text-xs text-muted md:hidden">{formatDate(o.created_at)}</span>
                  </td>
                  <td className="text-ink-soft">
                    {customerName(o) ?? '—'}
                    <span className="mt-1 block md:hidden"><span className={ORDER_STATUS_BADGE[o.status]}>{ORDER_STATUS_LABEL[o.status]}</span></span>
                  </td>
                  <td className="max-md:hidden"><span className={ORDER_STATUS_BADGE[o.status]}>{ORDER_STATUS_LABEL[o.status]}</span></td>
                  <td className="text-ink-soft max-md:hidden">{blanxerStatusLabel(o.blanxer_status)}</td>
                  <td className="whitespace-nowrap text-ink-soft max-md:hidden">{formatDate(o.created_at)}</td>
                  <td className="num whitespace-nowrap text-ink">{o.total != null ? formatRupees(o.total) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="card text-center">
          {!loaded ? (
            <p className="text-ink-soft">Loading…</p>
          ) : filtering ? (
            <p className="text-ink-soft">{unsentOnly && !search.trim() ? 'Every recent order has had its status email.' : 'No orders match.'}</p>
          ) : (
            <>
              <p className="text-ink-soft">No orders yet.</p>
              <p className="mt-1 text-sm text-muted">Use Sync from Blanxer to start tracking orders here.</p>
            </>
          )}
        </div>
      )}
    </div>
  )
}
