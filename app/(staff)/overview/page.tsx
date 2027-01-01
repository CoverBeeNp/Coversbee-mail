import type { Metadata } from 'next'
import Link from 'next/link'
import { requireUser } from '@/lib/auth/requireUser'
import { createServerClient, createServiceClient } from '@/lib/supabase/server'
import { monthToDate } from '@/lib/metrics/dailyMetrics'
import { nepalToday } from '@/lib/nepalTime'
import { monthPace } from '@/lib/analytics/periodCompare'
import { getDailyMetrics } from '@/lib/reports/cachedReports'
import { loadLateOrderCandidates } from '@/lib/overview/lateOrderCandidates'
import { getBankBalance } from '@/lib/bankBalance/bankBalance'
import { getSalesTarget } from '@/lib/targets/salesTarget'
import { listStatements } from '@/lib/statements/statements'
import { formatNepalTime, formatRupees } from '@/lib/format'
import { buildTodos } from '@/lib/overview/todos'
import { SYNC_STALE_AFTER_HOURS, isSyncStale } from '@/lib/overview/syncHealth'
import { UNSENT_EMAIL_DAYS, loadOrdersMissingEmail } from '@/lib/orders/unsentEmails'
import { countOpenFailures } from '@/lib/orders/failedEmails'
import { LATE_AFTER_DAYS, lateOrders } from '@/lib/analytics/deliverySpeed'
import { ORDER_STATUS_BADGE, ORDER_STATUS_LABEL, blanxerStatusLabel, type OrderStatus } from '@/lib/types'
import { tryLoadOffers } from '@/lib/blanxer/offers'
import { REMIND_DAYS } from '@/lib/planner/events'
import { loadEvents } from '@/lib/planner/loadEvents'
import { eventsWithoutOffer } from '@/lib/planner/matchOffers'
import { PageNotes } from '../PageNotes'
import { PaceChart } from './PaceChart'
import { TargetCard } from './TargetCard'

export const metadata: Metadata = { title: 'Today' }

const OFFERS_WAIT_MS = 2_000

const FAILED_SENDS_DAYS = 30
const OPEN_STATUSES: OrderStatus[] = ['received', 'dispatched', 'out_for_delivery']
const OPEN_ORDERS_SHOWN = 10
// Each step, and what staff do with the orders waiting there.
const STEPS: { status: OrderStatus; label: string; task: string }[] = [
  { status: 'received', label: 'To dispatch', task: 'Pack and hand over' },
  { status: 'dispatched', label: 'With courier', task: 'Follow up' },
  { status: 'out_for_delivery', label: 'Out for delivery', task: 'Confirm delivery' },
]

type OpenOrder = {
  id: string
  blanxer_order_number: string | null
  status: OrderStatus
  blanxer_status: string | null
  total: number | null
  created_at: string
  customers: { name: string | null } | null
}

type LateCustomer = { id: string; name: string | null; phone: string | null }

// Pulled out of the page component so the "impure function during render"
// lint rule (aimed at client component re-renders) doesn't apply here —
// this Server Component runs fresh per request regardless.
function daysAgoIso(days: number): string {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString()
}

function currentTime(): Date {
  return new Date()
}

function formatSyncedAt(iso: string | null | undefined): string {
  return iso ? formatNepalTime(iso) : 'never'
}

function waiting(createdAt: string, now: Date): string {
  const days = Math.floor((now.getTime() - new Date(createdAt).getTime()) / (24 * 60 * 60 * 1000))
  return days <= 0 ? 'Today' : days === 1 ? '1 day' : `${days} days`
}

export default async function TodayPage() {
  await requireUser()
  const now = currentTime()
  const supabase = await createServerClient()
  const service = createServiceClient()

  // All loaded together. Only open, older orders and this month's daily
  // totals, not every order.
  const [
    { data: openData, error: openError },
    failedSends,
    { data: syncState },
    orders,
    dailyRows,
    statements,
    bankBalance,
    unsentEmails,
    target,
    events,
    offers,
  ] = await Promise.all([
    // Oldest first. Open orders only, so this stays small as history grows.
    supabase
      .from('orders')
      .select('id, blanxer_order_number, status, blanxer_status, total, created_at, customers(name)')
      .in('status', OPEN_STATUSES)
      .order('created_at', { ascending: true }),
    countOpenFailures(supabase, daysAgoIso(FAILED_SENDS_DAYS)),
    service.from('blanxer_sync_state').select('last_synced_at').eq('id', true).single(),
    loadLateOrderCandidates(service, now),
    getDailyMetrics(),
    listStatements(),
    getBankBalance(),
    loadOrdersMissingEmail(supabase, now),
    getSalesTarget(),
    // A reminder only, so Today still opens without it.
    loadEvents(nepalToday(now)).catch((error) => {
      console.error((error as Error).message)
      return null
    }),
    // Blanxer can take seconds to answer. Today opens without the reminder then.
    Promise.race([tryLoadOffers(now), new Promise<null>((resolve) => setTimeout(resolve, OFFERS_WAIT_MS, null))]),
  ])
  const thisMonth = monthToDate(dailyRows, now)
  const pace = monthPace(dailyRows, nepalToday(now))

  // Empty steps would read as "nothing to do", so a failed load must not look like one.
  if (openError) throw new Error(`Failed to load open orders: ${openError.message}`)
  const openOrders = (openData ?? []) as unknown as OpenOrder[]
  const inStep = (status: OrderStatus) => openOrders.filter((order) => order.status === status)

  // Same rule as "Late right now" on the Data page, so the two counts agree.
  const late = lateOrders(
    orders.map((o) => ({ id: o.id, orderNumber: o.blanxer_order_number, status: o.status, createdAt: o.created_at, deliveredAt: o.delivered_at })),
    now
  )
  const orderById = new Map(orders.map((o) => [o.id, o]))
  const lateCustomerIds = [...new Set(late.map((o) => orderById.get(o.id)?.customer_id).filter((id): id is string => !!id))]
  const { data: lateCustomers } = lateCustomerIds.length
    ? await service.from('customers').select('id, name, phone').in('id', lateCustomerIds)
    : { data: [] as LateCustomer[] }
  const customerById = new Map(((lateCustomers ?? []) as LateCustomer[]).map((c) => [c.id, c]))

  // Revenue excludes the delivery charge, as on the finance dashboard. The
  // month is the Nepal calendar month (daily_metrics).

  // The order to-dos are the steps at the top of the page.
  const todos = buildTodos({
    received: inStep('received').length,
    dispatched: inStep('dispatched').length,
    outForDelivery: inStep('out_for_delivery').length,
    lateOrders: late.length,
    unsentEmails: unsentEmails.length,
    failedSends,
    statementMonths: statements.map((s) => s.month),
    // Without Blanxer's answer there is no telling, so nothing is asked.
    eventsWithoutOffer: events && offers ? eventsWithoutOffer(events, offers, nepalToday(now)) : [],
    now,
  }).filter((todo) => todo.group !== 'Orders')

  const profit = thisMonth.profit
  const lateIds = new Set(late.map((order) => order.id))
  const syncStale = isSyncStale(syncState?.last_synced_at, now)

  const money = [
    { label: 'Revenue', value: formatRupees(thisMonth.revenue) },
    { label: 'Expenses', value: formatRupees(thisMonth.expenses) },
    { label: 'Profit', value: formatRupees(profit), tone: profit < 0 ? 'text-negative' : 'text-positive' },
  ]

  return (
    <div className="page space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <div className="flex items-center gap-1.5">
          <h1 className="text-2xl font-bold text-ink">Today</h1>
          <PageNotes
            notes={[
              `An order is late when it is still open in Blanxer after ${LATE_AFTER_DAYS} days. Nine in ten orders arrive within 4.`,
              `Emails to send counts orders from the last ${UNSENT_EMAIL_DAYS} days that were delivered or cancelled without an email to the customer. Failed emails counts the last ${FAILED_SENDS_DAYS} days, unless they were sent since.`,
              `A warning shows here when there has been no complete sync for ${SYNC_STALE_AFTER_HOURS} hours.`,
              'This month follows the Nepal calendar day. Revenue leaves out delivery charges and cancelled or returned orders, and profit is revenue less the expenses entered.',
              'The sales target counts revenue the same way. On pace means sales have reached an even share of it for the days already finished, marked on the bar. A target stays until you change it.',
              `An event is listed under Also to do from ${REMIND_DAYS} days before it until Blanxer has an offer for it.`,
              'The bank balance is the last one staff typed in on the Data page.',
            ]}
          />
        </div>
        <p className="text-sm text-muted">Last synced {formatSyncedAt(syncState?.last_synced_at)}</p>
      </div>

      {syncStale && (
        <p role="alert" className="alert-error">
          The last complete sync from Blanxer was {formatSyncedAt(syncState?.last_synced_at)}. Orders and figures may be out of date.
          Press Sync, and if it keeps failing, check the message under the button.
        </p>
      )}

      {/* The order line: every open order is in one of these cells. */}
      <section aria-label="Open orders by step" className="card md:py-8">
        <ol className="isolate grid grid-cols-3">
          {STEPS.map((step, i) => {
            const orders = inStep(step.status)
            const lateHere = orders.filter((order) => lateIds.has(order.id)).length
            return (
              <li key={step.status} className="relative">
                {i > 0 && <span aria-hidden className="absolute -z-10 right-1/2 top-8 h-0.5 w-full bg-line md:top-12" />}
                <Link href={`/orders?status=${step.status}`} className="group relative flex flex-col items-center gap-2 rounded-lg px-1 text-center">
                  <span className={`cell h-16 w-14 text-xl transition-colors md:h-24 md:w-[84px] md:text-4xl ${orders.length > 0 ? 'cell-on group-hover:bg-gold-dark' : 'cell-off'}`}>
                    {orders.length}
                  </span>
                  <span className="text-sm font-semibold text-ink md:text-base">{step.label}</span>
                  <span className="text-xs text-muted md:text-sm">{orders.length > 0 ? step.task : 'Nothing waiting'}</span>
                  {lateHere > 0 && <span className="badge-danger">{lateHere} late</span>}
                </Link>
              </li>
            )
          })}
        </ol>
      </section>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {late.length > 0 && (
            <section id="late" className="table-shell scroll-mt-6">
              <div className="border-b border-line px-4 py-3">
                <h2 className="font-semibold text-ink">Late orders ({late.length})</h2>
                <p className="text-sm text-muted">Still open in Blanxer after {LATE_AFTER_DAYS} days. Check with the courier or the customer.</p>
              </div>
              <div className="overflow-x-auto">
                <table>
                  <thead>
                    <tr>
                      <th>Order</th>
                      <th>Customer</th>
                      <th>Phone</th>
                      <th className="max-md:hidden">Blanxer status</th>
                      <th>Waiting</th>
                    </tr>
                  </thead>
                  <tbody>
                    {late.map((order) => {
                      const row = orderById.get(order.id)
                      const customer = row?.customer_id ? customerById.get(row.customer_id) : undefined
                      return (
                        <tr key={order.id} className={row?.workflow_status ? 'row-link' : undefined}>
                          <td>
                            {/* Orders outside the email workflow have no order page. */}
                            {row?.workflow_status ? (
                              <Link href={`/orders/${order.id}`} className="font-semibold text-ink row-target">#{order.orderNumber}</Link>
                            ) : (
                              <span className="font-semibold text-ink">#{order.orderNumber}</span>
                            )}
                          </td>
                          <td className="text-ink-soft">{customer?.name ?? '—'}</td>
                          <td className="whitespace-nowrap text-ink-soft">{customer?.phone ? <a className="text-link relative z-10" href={`tel:${customer.phone}`}>{customer.phone}</a> : '—'}</td>
                          <td className="text-ink-soft max-md:hidden">{blanxerStatusLabel(order.status)}</td>
                          <td className="whitespace-nowrap tabular-nums text-negative">{Math.floor(order.ageDays)} days</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <section className="table-shell">
            <div className="flex items-center justify-between gap-4 border-b border-line px-4 py-3">
              <h2 className="font-semibold text-ink">
                {openOrders.length > OPEN_ORDERS_SHOWN ? `Oldest ${OPEN_ORDERS_SHOWN} of ${openOrders.length} open orders` : `Open orders (${openOrders.length})`}
              </h2>
              <Link href="/orders" className="text-link text-sm">All orders</Link>
            </div>
            {openOrders.length > 0 ? (
              <table>
                <thead>
                  <tr>
                    <th>Order</th>
                    <th>Customer</th>
                    <th className="max-md:hidden">Status</th>
                    <th>Waiting</th>
                    <th className="num max-md:hidden">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {openOrders.slice(0, OPEN_ORDERS_SHOWN).map((order) => (
                    <tr key={order.id} className="row-link">
                      <td>
                        <Link href={`/orders/${order.id}`} className="row-target font-semibold text-ink">#{order.blanxer_order_number}</Link>
                      </td>
                      <td className="text-ink-soft">
                        {order.customers?.name ?? '—'}
                        <span className="mt-1 block md:hidden"><span className={ORDER_STATUS_BADGE[order.status]}>{ORDER_STATUS_LABEL[order.status]}</span></span>
                      </td>
                      <td className="max-md:hidden"><span className={ORDER_STATUS_BADGE[order.status]}>{ORDER_STATUS_LABEL[order.status]}</span></td>
                      <td className="whitespace-nowrap text-ink-soft">{waiting(order.created_at, now)}</td>
                      <td className="num whitespace-nowrap text-ink max-md:hidden">{order.total != null ? formatRupees(order.total) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="px-4 py-4 text-sm text-muted">No open orders. New ones appear after the next sync.</p>
            )}
          </section>
        </div>

        <div className="space-y-6">
          <section className="card">
            <h2 className="font-semibold text-ink">Also to do</h2>
            {todos.length > 0 ? (
              <ul className="-mx-2 mt-2">
                {todos.map((todo) => (
                  <li key={todo.href}>
                    <Link href={todo.href} className="flex items-center justify-between gap-3 rounded-lg px-2 py-2 text-sm text-ink transition-colors hover:bg-paper">
                      <span>{todo.label}</span>
                      {todo.count !== null && <span className="font-semibold tabular-nums">{todo.count}</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-muted">Emails, offers and statements are up to date.</p>
            )}
          </section>

          <TargetCard target={target} soFar={pace.soFar} lastMonth={pace.lastTotal} today={nepalToday(now)} />

          <section className="card">
            <div className="flex items-baseline justify-between gap-4">
              <h2 className="font-semibold text-ink">This month</h2>
              <Link href="/finance" className="text-link text-sm">All figures</Link>
            </div>
            <div className="mt-2"><PaceChart pace={pace} /></div>
            <dl className="mt-4 space-y-2 text-sm">
              {money.map((row) => (
                <div key={row.label} className="flex items-baseline justify-between gap-4">
                  <dt className="text-muted">{row.label}</dt>
                  <dd className={`text-base font-semibold tabular-nums ${row.tone ?? 'text-ink'}`}>{row.value}</dd>
                </div>
              ))}
              {thisMonth.expenses === 0 && <div className="text-xs text-muted"><dt className="sr-only">Note</dt><dd>No expenses entered this month yet, so profit is the same as revenue.</dd></div>}
              <div className="flex items-baseline justify-between gap-4 border-t border-line pt-2">
                <dt className="text-muted">Bank balance now</dt>
                <dd className="text-base font-semibold tabular-nums text-ink">{formatRupees(bankBalance)}</dd>
              </div>
            </dl>
          </section>
        </div>
      </div>
    </div>
  )
}
