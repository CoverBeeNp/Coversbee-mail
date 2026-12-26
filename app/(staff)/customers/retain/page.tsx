import type { Metadata } from 'next'
import Link from 'next/link'
import { requireUser } from '@/lib/auth/requireUser'
import { createServiceClient } from '@/lib/supabase/server'
import { fetchAllRows } from '@/lib/supabase/fetchAllRows'
import { getReportOrders } from '@/lib/reports/cachedReports'
import { DEFAULT_RETAIN_DAYS, RETAIN_DAY_OPTIONS, lapsedCustomers } from '@/lib/customers/retain'
import { formatDate, formatRupees } from '@/lib/format'
import { toCsv } from '@/lib/csv'
import { PageNotes } from '../../PageNotes'
import { ExportCsvButton } from '../../finance/ExportCsvButton'

export const metadata: Metadata = { title: 'Retain Customer' }

export const dynamic = 'force-dynamic'

type CustomerRow = { id: string; name: string; phone: string | null; email: string | null; subscribed_to_marketing: boolean }

const SHOWN_AT_FIRST = 100

function currentTime(): Date {
  return new Date()
}

export default async function RetainCustomerPage({ searchParams }: { searchParams: Promise<{ days?: string; repeat?: string; all?: string }> }) {
  await requireUser()
  const params = await searchParams
  const days = RETAIN_DAY_OPTIONS.includes(Number(params.days)) ? Number(params.days) : DEFAULT_RETAIN_DAYS
  const repeatOnly = params.repeat === '1'

  // The service role, because historical orders are hidden from browser clients
  // and those customers are the ones most worth winning back.
  const service = createServiceClient()
  const [orders, customers] = await Promise.all([
    getReportOrders(),
    fetchAllRows<CustomerRow>(service, 'customers', 'id, name, phone, email, subscribed_to_marketing', 'created_at'),
  ])

  const lapsed = lapsedCustomers(
    orders.map((o) => ({ customerId: o.customer_id, status: o.status, createdAt: o.created_at, total: o.total, deliveryCharge: o.delivery_charge })),
    customers.map((c) => ({ id: c.id, name: c.name, phone: c.phone, email: c.email, subscribed: c.subscribed_to_marketing })),
    currentTime(),
    days
  ).filter((c) => !repeatOnly || c.orders > 1)

  const visible = params.all === '1' ? lapsed : lapsed.slice(0, SHOWN_AT_FIRST)

  const csv = toCsv(
    ['Name', 'Phone', 'Email', 'Orders', 'Spent', 'Last order', 'Days since', 'Email marketing'],
    lapsed.map((c) => [
      c.name,
      c.phone ?? '',
      c.email ?? '',
      c.orders,
      c.spent,
      c.lastOrderAt.slice(0, 10),
      c.daysSince,
      c.subscribed ? 'Subscribed' : 'Unsubscribed',
    ])
  )

  return (
    <div className="page">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-ink">Retain Customer</h1>
          <p className="text-sm text-muted">
            Customers who have bought before but not in the last {days} days, most valuable first. Contact them one at a time.
          </p>
        </div>
        <ExportCsvButton filename={`retain-customers-${days}-days.csv`} csv={csv} />
      </div>

      <div className="mb-5 flex flex-wrap items-center gap-3 text-sm">
        <span className="text-muted">No order in</span>
        <div className="segments">
          {RETAIN_DAY_OPTIONS.map((option) => (
            <Link
              key={option}
              href={`/customers/retain?days=${option}${repeatOnly ? '&repeat=1' : ''}`}
              aria-current={option === days}
              className={`segment ${option === days ? 'segment-on' : ''}`}
            >
              {option} days
            </Link>
          ))}
        </div>
        <div className="segments">
          <Link href={`/customers/retain?days=${days}`} aria-current={!repeatOnly} className={`segment ${repeatOnly ? '' : 'segment-on'}`}>All buyers</Link>
          <Link href={`/customers/retain?days=${days}&repeat=1`} aria-current={repeatOnly} className={`segment ${repeatOnly ? 'segment-on' : ''}`}>Repeat buyers</Link>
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
                <th className="max-md:hidden">Email marketing</th>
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
                  </td>
                  <td className="max-md:hidden">
                    <span className={c.subscribed ? 'badge-success' : 'badge-neutral'}>
                      {c.subscribed ? 'Subscribed' : 'Unsubscribed'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {visible.length < lapsed.length && (
            <div className="border-t border-line p-3 text-center">
              <Link scroll={false} className="btn-outline" href={`/customers/retain?days=${days}${repeatOnly ? '&repeat=1' : ''}&all=1`}>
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
      <PageNotes
        notes={[
          `A customer is listed when their last order was at least ${days} days ago. Pick another number of days at the top.`,
          "Cancelled and returned orders don't count, and spending leaves out delivery charges.",
          'Customers who spent the most come first.',
        ]}
      />
    </div>
  )
}
