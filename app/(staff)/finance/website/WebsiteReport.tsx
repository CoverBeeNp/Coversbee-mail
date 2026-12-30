import type { CartPicks, CaseRow, StepRow, TrendPoint, VisitRow } from '@/lib/website/traffic'
import { SHOP_EVENTS_FROM } from '@/lib/website/traffic'
import { CHART } from '@/lib/chartTheme'
import { formatCount, formatDate, formatPercent } from '@/lib/format'
import { BarList, ChartCard } from '../../charts/parts'
import { StatTile } from '../../StatTile'
import { VisitTrend } from './VisitTrend'
import { CaseTable } from './CaseTable'
import { CartOptions } from './CartOptions'

const ROWS_SHOWN = 8

function share(part: number, whole: number): string {
  return whole > 0 ? formatPercent((part / whole) * 100) : '—'
}

// Everything below the date filter. Kept apart from the page so it can be
// rendered with any figures.
export function WebsiteReport({
  visitors,
  visits,
  elsewhere,
  orders,
  trend,
  sources,
  pages,
  cities,
  devices,
  steps,
  cases,
  picks,
  eventsFrom,
  warnings,
}: {
  visitors: number
  visits: number
  // Visits from outside Nepal, in none of the other figures.
  elsewhere: number
  // Null when the app's own orders couldn't be read.
  orders: number | null
  trend: { unit: 'day' | 'week'; points: TrendPoint[] }
  sources: VisitRow[]
  pages: VisitRow[]
  cities: VisitRow[]
  devices: VisitRow[]
  steps: StepRow[]
  cases: CaseRow[] | null
  picks: CartPicks | null
  // The first day of these dates with views and carts, or null when none have them.
  eventsFrom: string | null
  warnings: string[]
}) {
  const carts = steps.find((step) => step.label === 'Added to cart')?.people ?? 0
  const visited = steps[0]?.people ?? 0
  const since = eventsFrom === SHOP_EVENTS_FROM ? ` Counted from ${formatDate(SHOP_EVENTS_FROM)}.` : ''

  return (
    <>
      {elsewhere > 0 && <p className="max-w-prose text-sm text-muted">Visits from Nepal only. {formatCount(elsewhere)} from other countries or an unknown place {elsewhere === 1 ? 'is' : 'are'} left out.</p>}
      {warnings.map((warning) => <p key={warning} className="max-w-prose text-sm text-muted">{warning}</p>)}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Visitors" value={formatCount(visitors)} note={`${formatCount(visits)} visits`} />
        <StatTile label="Website orders" value={orders === null ? '—' : formatCount(orders)} note="From Blanxer" />
        <StatTile label="Visits for each order" value={orders ? formatCount(visits / orders) : '—'} note={orders ? 'Lower is better' : 'No website orders in these dates'} />
        <StatTile label="Added to cart" value={eventsFrom ? formatCount(carts) : '—'} note={eventsFrom ? `${share(carts, visited)} of visitors.${since}` : `Counted from ${formatDate(SHOP_EVENTS_FROM)}`} />
      </div>

      <VisitTrend unit={trend.unit} points={trend.points} withOrders={orders !== null} />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <VisitCard title="Where visits come from" one="From" others="places" rows={sources} visits={visits} takeaway={(top, part) => `${top.label} brings ${part} of visits.`} />
        <Steps steps={steps} since={since} />
      </div>

      {cases ? <CaseTable cases={cases} since={since} /> : (
        <section className="card">
          <h2 className="font-semibold text-ink">Cases people look at</h2>
          <p className="mt-1 text-sm text-muted">{eventsFrom ? 'Couldn’t load sales and stock to show beside the cases. Reload the page to try again.' : `The shop began counting views of each case on ${formatDate(SHOP_EVENTS_FROM)}. Pick dates from that day on to see them.`}</p>
        </section>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {picks && <CartOptions picks={picks} since={since} />}
        <VisitCard title="First page of the visit" one="Page" others="pages" rows={pages} visits={visits} takeaway={(top, part) => `${top.label}: ${part} of visits start here.`} />
        <VisitCard title="Which city" one="City" others="cities" rows={cities} visits={visits} takeaway={(top, part) => `${top.label} has ${part} of visits.`} />
        <VisitCard title="Phone or computer" one="Device" others="devices" rows={devices} visits={visits} takeaway={(top, part) => `${top.label}: ${part} of visits.`} />
      </div>
    </>
  )
}

// Visits ranked by where they came from, where they landed or which city.
function VisitCard({ title, one, others, rows: all, visits, takeaway }: { title: string; one: string; others: string; rows: VisitRow[]; visits: number; takeaway: (top: VisitRow, share: string) => string }) {
  // One leftover row is named rather than called "1 other".
  const cut = all.length === ROWS_SHOWN + 1 ? all.length : ROWS_SHOWN
  const rest = all.slice(cut)
  const sum = (key: 'visits' | 'carts' | 'checkouts' | 'orders') => rest.reduce((total, row) => total + row[key], 0)
  const rows = rest.length > 0 ? [...all.slice(0, cut), { label: `${rest.length} other ${others}`, visits: sum('visits'), carts: sum('carts'), checkouts: sum('checkouts'), orders: sum('orders') }] : all
  const counted = (row: VisitRow) => [row.carts > 0 && `${formatCount(row.carts)} added to cart`, row.orders > 0 && `${formatCount(row.orders)} ordered`].filter(Boolean).join(', ')
  return (
    <ChartCard
      title={title}
      takeaway={all[0] && takeaway(all[0], share(all[0].visits, visits))}
      empty={all.length === 0 && 'Google has nothing for these dates.'}
      table={{ columns: [one, 'Visits', 'Added to cart', 'Checkouts', 'Orders Google counts'], rows: all.map((row) => [row.label, formatCount(row.visits), formatCount(row.carts), formatCount(row.checkouts), formatCount(row.orders)]) }}
    >
      <BarList color={CHART.count} rows={rows.map((row) => ({ label: row.label, value: row.visits, display: formatCount(row.visits), detail: counted(row) || undefined }))} />
    </ChartCard>
  )
}

function Steps({ steps, since }: { steps: StepRow[]; since: string }) {
  const visited = steps[0]?.people ?? 0
  return (
    <ChartCard
      title="From visit to order"
      takeaway={`How many visitors reach each step.${since}`}
      empty={visited === 0 && (steps.length === 0 ? `Counted from ${formatDate(SHOP_EVENTS_FROM)}. Pick dates from that day on to see it.` : 'Nothing counted yet. Google can take a day or two.')}
    >
      <BarList color={CHART.count} rows={steps.map((step, i) => ({ label: step.label, value: step.people, display: formatCount(step.people), detail: i > 0 ? `${share(step.people, visited)} of visitors` : undefined }))} />
    </ChartCard>
  )
}
