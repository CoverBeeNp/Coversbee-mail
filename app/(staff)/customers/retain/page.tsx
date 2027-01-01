import { nepalDay } from '@/lib/nepalTime'
import type { Metadata } from 'next'
import Link from 'next/link'
import { requireUser } from '@/lib/auth/requireUser'
import { createServiceClient } from '@/lib/supabase/server'
import { fetchAllRows } from '@/lib/supabase/fetchAllRows'
import { getReportOrders } from '@/lib/reports/cachedReports'
import { DEFAULT_RETAIN_DAYS, RETAIN_DAY_OPTIONS, lapsedCustomers } from '@/lib/customers/retain'
import { isRevenueOrder } from '@/lib/analytics/orderFilters'
import { BACK_WITHIN_DAYS, broughtBack } from '@/lib/customers/broughtBack'
import { COMEBACK_DAILY_LIMIT, COMEBACK_GAP_DAYS, COMEBACK_TEMPLATE, COMEBACK_TEMPLATES, comebackMessage } from '@/lib/customers/comebackText'
import { designName, phonesOf } from '@/lib/restock/phones'
import type { OrderItem } from '@/lib/types'
import { BroughtBackCard } from './BroughtBackCard'
import { ComebackEmail } from './ComebackEmail'
import { formatDate, formatRupees } from '@/lib/format'
import { toCsv } from '@/lib/csv'
import { PageNotes } from '../../PageNotes'
import { ExportCsvButton } from '../../finance/ExportCsvButton'

export const metadata: Metadata = { title: 'Retain Customer' }

export const dynamic = 'force-dynamic'

type SentRow = { order_id: string | null; customer_id: string; template_used: string; status: string; sent_at: string }
type CustomerRow = { id: string; name: string; phone: string | null; email: string | null; subscribed_to_marketing: boolean }

const SHOWN_AT_FIRST = 100

const canEmail = (c: { email: string | null; subscribed: boolean }) => Boolean(c.email) && c.subscribed

function emailedLately(sentAt: string | undefined, now: Date): boolean {
  return sentAt !== undefined && now.getTime() - Date.parse(sentAt) < COMEBACK_GAP_DAYS * 24 * 60 * 60 * 1000
}

function currentTime(): Date {
  return new Date()
}

export default async function RetainCustomerPage({ searchParams }: { searchParams: Promise<{ days?: string; repeat?: string; email?: string; all?: string }> }) {
  await requireUser()
  const params = await searchParams
  const days = RETAIN_DAY_OPTIONS.includes(Number(params.days)) ? Number(params.days) : DEFAULT_RETAIN_DAYS
  const repeatOnly = params.repeat === '1'
  const emailOnly = params.email === '1'
  const link = (change: { days?: number; repeat?: boolean; email?: boolean; all?: boolean }) => {
    const next = { days, repeat: repeatOnly, email: emailOnly, all: false, ...change }
    return `/customers/retain?days=${next.days}${next.repeat ? '&repeat=1' : ''}${next.email ? '&email=1' : ''}${next.all ? '&all=1' : ''}`
  }

  // The service role, because historical orders are hidden from browser clients
  // and those customers are the ones most worth winning back.
  const now = currentTime()
  const service = createServiceClient()
  const [orders, customers, log] = await Promise.all([
    getReportOrders(),
    fetchAllRows<CustomerRow>(service, 'customers', 'id, name, phone, email, subscribed_to_marketing', 'created_at'),
    fetchAllRows<SentRow>(service, 'email_log', 'id, order_id, customer_id, template_used, status, sent_at', 'sent_at').then((rows) => rows.filter((row) => row.status === 'sent')),
  ])

  const lapsed = lapsedCustomers(
    orders.map((o) => ({ customerId: o.customer_id, status: o.status, createdAt: o.created_at, total: o.total, deliveryCharge: o.delivery_charge })),
    customers.map((c) => ({ id: c.id, name: c.name, phone: c.phone, email: c.email, subscribed: c.subscribed_to_marketing })),
    now,
    days
  ).filter((c) => (!repeatOnly || c.orders > 1) && (!emailOnly || canEmail(c)))

  // What they bought last, for the opening line of the email.
  const lastItem = new Map<string, { design: string | null; phone: string | null }>()
  for (const order of orders) {
    const item = (order.parsed_items as OrderItem[] | null)?.[0]
    if (order.customer_id && item && isRevenueOrder(order.status)) lastItem.set(order.customer_id, { design: item.name ? designName(item.name) : null, phone: phonesOf(item.variant ?? null)[0] ?? null })
  }
  const lastComeback = new Map(log.filter((row) => COMEBACK_TEMPLATES.includes(row.template_used)).map((row) => [row.customer_id, row.sent_at]))

  const later = orders.filter((o) => isRevenueOrder(o.status)).map((o) => ({ customerId: o.customer_id, createdAt: o.created_at, amount: (o.total ?? 0) - (o.delivery_charge ?? 0) }))
  const contacts = (template: string) => log.filter((row) => row.template_used === template).map((row) => ({ customerId: row.customer_id, at: row.sent_at }))
  const delivered = contacts('delivered')
  // The same orders without the email, since the first one went out.
  const firstEmail = delivered[0]?.at
  const told = new Set(log.filter((row) => row.template_used === 'delivered').map((row) => row.order_id))
  const untold = orders.filter((o) => o.customer_id && o.status === 'Delivered' && firstEmail && (o.delivered_at ?? o.created_at) >= firstEmail && !told.has(o.id)).map((o) => ({ customerId: o.customer_id!, at: o.delivered_at ?? o.created_at }))
  const results = [
    { label: 'Come-back email', result: broughtBack(contacts(COMEBACK_TEMPLATE), later, now) },
    { label: 'Email after 8 weeks', result: broughtBack(contacts('eight_weeks'), later, now) },
    { label: 'Delivered email', result: broughtBack(delivered, later, now) },
    { label: 'Delivered, no email', result: broughtBack(untold, later, now) },
  ]
  const nameOf = new Map(customers.map((c) => [c.id, c.name]))

  const action = (c: (typeof lapsed)[number]) =>
    !canEmail(c) ? (
      <span className="text-xs text-muted">{c.email ? 'Unsubscribed' : 'No email'}</span>
    ) : emailedLately(lastComeback.get(c.id), now) ? (
      <span className="text-xs text-muted">Emailed {formatDate(lastComeback.get(c.id)!)}</span>
    ) : (
      <ComebackEmail customerId={c.id} name={c.name} email={c.email!} message={comebackMessage(lastItem.get(c.id)?.design ?? null, lastItem.get(c.id)?.phone ?? null)} />
    )

  const visible = params.all === '1' ? lapsed : lapsed.slice(0, SHOWN_AT_FIRST)

  const csv = toCsv(
    ['Name', 'Phone', 'Email', 'Orders', 'Spent', 'Last order', 'Days since', 'Email marketing'],
    lapsed.map((c) => [
      c.name,
      c.phone ?? '',
      c.email ?? '',
      c.orders,
      c.spent,
      nepalDay(c.lastOrderAt),
      c.daysSince,
      c.subscribed ? 'Subscribed' : 'Unsubscribed',
    ])
  )

  return (
    <div className="page">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-1.5">
            <h1 className="text-2xl font-bold text-ink">Retain Customer</h1>
            <PageNotes
              notes={[
                `A customer is listed when their last order was at least ${days} days ago. Pick another number of days at the top.`,
                "Cancelled and returned orders don't count, and spending leaves out delivery charges.",
                'Customers who spent the most come first.',
                `Up to ${COMEBACK_DAILY_LIMIT} come-back emails can go out a day, counting the ones the app sends after 8 weeks, and one customer gets at most one in ${COMEBACK_GAP_DAYS} days. Zoho blocks a mailbox that sends many at once.`,
                `Someone came back if they ordered within ${BACK_WITHIN_DAYS} days of the email. They might have ordered anyway, so compare the rows rather than reading one alone.`,
                'The Delivered, no email row is orders delivered since the first Delivered email went out.',
                `The share counts everyone emailed, so it can still rise while some have time left to order.`,
              ]}
            />
          </div>
          <p className="text-sm text-muted">
            Customers who have bought before but not in the last {days} days, most valuable first. Email them one at a time.
          </p>
        </div>
        <ExportCsvButton filename={`retain-customers-${days}-days.csv`} csv={csv} />
      </div>

      <BroughtBackCard results={results} nameOf={nameOf} />

      <div className="mb-5 flex flex-wrap items-center gap-3 text-sm">
        <span className="text-muted">No order in</span>
        <div className="segments">
          {RETAIN_DAY_OPTIONS.map((option) => (
            <Link
              key={option}
              href={link({ days: option })}
              aria-current={option === days}
              className={`segment ${option === days ? 'segment-on' : ''}`}
            >
              {option} days
            </Link>
          ))}
        </div>
        <div className="segments">
          <Link href={link({ repeat: false })} aria-current={!repeatOnly} className={`segment ${repeatOnly ? '' : 'segment-on'}`}>All buyers</Link>
          <Link href={link({ repeat: true })} aria-current={repeatOnly} className={`segment ${repeatOnly ? 'segment-on' : ''}`}>Repeat buyers</Link>
        </div>
        <div className="segments">
          <Link href={link({ email: false })} aria-current={!emailOnly} className={`segment ${emailOnly ? '' : 'segment-on'}`}>Everyone</Link>
          <Link href={link({ email: true })} aria-current={emailOnly} className={`segment ${emailOnly ? 'segment-on' : ''}`}>Can be emailed</Link>
        </div>
      </div>

      {lapsed.length > 0 ? (
        <div className="table-shell overflow-x-auto">
          <table>
            <thead>
              <tr>
                <th>Customer</th>
                <th className="max-md:hidden">Phone</th>
                <th className="max-md:hidden">Email</th>
                <th className="max-md:hidden">Orders</th>
                <th className="num">Spent</th>
                <th>Last order</th>
                <th className="max-md:hidden"><span className="sr-only">Email them</span></th>
              </tr>
            </thead>
            <tbody>
              {visible.map((c) => (
                <tr key={c.id}>
                  <td className="font-medium text-ink">
                    {c.name}
                    {c.phone && <a href={`tel:${c.phone}`} className="text-link mt-0.5 block w-fit md:hidden">{c.phone}</a>}
                  </td>
                  <td className="whitespace-nowrap text-ink-soft max-md:hidden">{c.phone ? <a className="text-link" href={`tel:${c.phone}`}>{c.phone}</a> : '—'}</td>
                  <td className="text-ink-soft max-md:hidden">{c.email ?? '—'}</td>
                  <td className="tabular-nums text-ink-soft max-md:hidden">{c.orders}</td>
                  <td className="num whitespace-nowrap text-ink-soft">
                    {formatRupees(c.spent)}
                    <span className="block text-xs text-muted md:hidden">{c.orders} {c.orders === 1 ? 'order' : 'orders'}</span>
                  </td>
                  <td className="whitespace-nowrap text-ink-soft">
                    {formatDate(c.lastOrderAt)} <span className="text-muted max-md:block max-md:text-xs">({c.daysSince} days)</span>
                    <span className="mt-1 block md:hidden">{action(c)}</span>
                  </td>
                  <td className="text-right max-md:hidden">{action(c)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {visible.length < lapsed.length && (
            <div className="border-t border-line p-3 text-center">
              <Link scroll={false} className="btn-outline" href={link({ all: true })}>
                Show all {lapsed.length.toLocaleString()}
              </Link>
            </div>
          )}
        </div>
      ) : (
        <div className="card text-center">
          <p className="text-ink-soft">No customers match.</p>
        </div>
      )}
      <p className="mb-6 mt-3 text-sm text-muted">{lapsed.length.toLocaleString()} customers.</p>
    </div>
  )
}
