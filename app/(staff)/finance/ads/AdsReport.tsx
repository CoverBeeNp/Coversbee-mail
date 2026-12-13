import type { DailyMetric } from '@/lib/metrics/dailyMetrics'
import {
  adTotals,
  boostSummaries,
  buckets,
  daysInRange,
  ratio,
  spendComparison,
  toAdDay,
  trendUnit,
  type AdTotals,
  type Bucket,
  type SpendComparison,
  type AdResultRow,
} from '@/lib/ads/adInsights'
import { audienceByDesign, type AudienceRow } from '@/lib/ads/audience'
import { captionOf } from '@/lib/ads/matchProduct'
import type { AdDesign } from '@/lib/ads/loadAds'
import { formatAmount, formatCount, formatPercent, formatUsd } from '@/lib/format'
import { StatTile } from '../../StatTile'
import { DateRangeFilter } from '../DateRangeFilter'
import { AdTrendCharts } from './AdTrendCharts'
import { SpendScatter } from './SpendScatter'
import { BoostTable } from './BoostTable'
import { AudienceSection, type UnmatchedBoost } from './AudienceSection'

function usdOrDash(value: number | null): string {
  return value === null ? '—' : formatUsd(value)
}

function monthName(month: string): string {
  const [year, monthNum] = month.split('-').map(Number)
  return new Date(Date.UTC(year, monthNum - 1, 1)).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' })
}

// The whole Ads & sales page below the title, worked out from daily_metrics
// and stg_ad_results rows. Kept apart from the page so it can be rendered
// with any rows.
export function AdsReport({
  metricRows,
  adRows,
  audience = null,
  from,
  to,
}: {
  metricRows: DailyMetric[]
  adRows: AdResultRow[]
  // Null until migration 0022 is in place.
  audience?: { audienceRows: AudienceRow[]; adDesigns: AdDesign[] } | null
  from?: string
  to?: string
}) {
  const days = daysInRange(metricRows.map(toAdDay), from, to)
  const boostRows = daysInRange(
    adRows.map((row) => ({ ...row, day: String(row.day).slice(0, 10) })),
    from,
    to
  )
  const totals = adTotals(days)
  const deepConversations = boostRows.reduce((sum, row) => sum + Number(row.deep_conversations ?? 0), 0)
  const unit = trendUnit(days)
  const trend = buckets(days, unit)
  const weeks = buckets(days, 'week')
  const comparison = spendComparison(weeks)
  const boosts = boostSummaries(boostRows)
  const months = buckets(days, 'month')
  const scatter = weeks
    .filter((week) => week.dayCount === 7)
    .map((week) => ({ start: week.start, adSpend: week.adSpend, revenue: week.revenue, orders: week.orders }))
  const hasFilter = Boolean(from || to)
  const designByAd = new Map((audience?.adDesigns ?? []).map((ad) => [ad.ad_id, ad]))
  const byDesign = audience ? audienceByDesign(audience.audienceRows, from, to) : null
  const unmatched: UnmatchedBoost[] = boosts
    .filter((boost) => designByAd.get(boost.adId)?.matched_by === 'none')
    .map((boost) => ({
      adId: boost.adId,
      caption: captionOf({ caption: designByAd.get(boost.adId)?.caption, name: boost.name }),
      spend: boost.spend,
      conversations: boost.conversations,
    }))
    .sort((a, b) => b.spend - a.spend)

  return (
    <div className="page space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-ink">Ads &amp; sales</h1>
        <p className="mt-1 text-sm text-muted">
          Instagram boosts and what sold alongside them. Ad spend is in US dollars, as Meta bills it; sales are in rupees.
        </p>
      </div>

      <div className="card">
        <DateRangeFilter from={from} to={to} basePath="/finance/ads" />
      </div>

      {totals.adSpend === 0 && totals.orders === 0 ? (
        <div className="card">
          <p className="text-sm text-muted">No ad spend or orders {hasFilter ? 'in this range' : 'yet'}.</p>
        </div>
      ) : (
        <>
          <Headline totals={totals} />
          <Funnel totals={totals} deepConversations={deepConversations} />
          {trend.length > 0 && <AdTrendCharts data={trend} unit={unit} />}
          <SpendWeeks comparison={comparison} scatter={scatter} />
          {byDesign && <AudienceSection designs={byDesign.designs} unmatched={unmatched} />}
          <BoostTable
            boosts={boosts}
            designs={audience ? Object.fromEntries(audience.adDesigns.map((ad) => [ad.ad_id, ad.product_name])) : null}
          />
          <MonthTable months={months} />
          <Notes />
        </>
      )}
    </div>
  )
}

function Headline({ totals }: { totals: AdTotals }) {
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Ad spend" value={formatUsd(totals.adSpend)} />
        <StatTile label="Sales" value={formatAmount(totals.revenue)} note={`${formatCount(totals.orders)} orders`} />
        <StatTile
          label="Sales per $1 of ads"
          value={totals.revenuePerDollar === null ? '—' : `Rs ${formatAmount(totals.revenuePerDollar)}`}
          note="All sales, not only those from ads"
        />
        <StatTile label="Cost per conversation" value={usdOrDash(totals.costPerConversation)} note={`${formatCount(totals.conversations)} started`} />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <StatTile size="small" label="Ad cost per order" value={usdOrDash(totals.costPerOrder)} />
        <StatTile size="small" label="New customers" value={formatCount(totals.newCustomers)} />
        <StatTile size="small" label="Ad cost per new customer" value={usdOrDash(totals.costPerNewCustomer)} />
        <StatTile size="small" label="Views" value={formatCount(totals.impressions)} note={`${usdOrDash(totals.costPerThousandViews)} per 1,000`} />
        <StatTile size="small" label="Clicks" value={formatCount(totals.clicks)} note={totals.clickRate === null ? null : `${formatPercent(totals.clickRate)} of views`} />
        <StatTile size="small" label="Orders Meta counts" value={formatCount(totals.metaOrders)} note="Meta's own count" />
      </div>
    </div>
  )
}

// A list rather than bars: the steps run from millions down to hundreds, so
// bars would make the later steps invisible.
function Funnel({ totals, deepConversations }: { totals: AdTotals; deepConversations: number }) {
  const steps = [
    { label: 'Views', value: totals.impressions, note: 'Times a boosted post was shown' },
    { label: 'Clicks', value: totals.clicks, note: 'Any click on the post, profile or link' },
    { label: 'Conversations started', value: totals.conversations, note: 'Someone messaged after seeing a boost' },
    { label: 'Real conversations', value: deepConversations, note: 'The customer sent 3 or more messages' },
    { label: 'Orders Meta counts', value: totals.metaOrders, note: "Meta's estimate of orders from its ads" },
    { label: 'All orders', value: totals.orders, note: 'Every order in Blanxer, ads or not' },
  ]
  return (
    <section className="card">
      <h2 className="mb-4 font-semibold">From boost to order</h2>
      <ol className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
        {steps.map((step, i) => {
          const previous = i > 0 ? steps[i - 1].value : null
          const share = previous !== null && i < steps.length - 1 ? ratio(step.value, previous) : null
          return (
            <li key={step.label} className="rounded-2xl border border-line px-4 py-3">
              <p className="text-xs text-muted">{step.label}</p>
              <p className="mt-1 text-lg font-bold tabular-nums text-ink">{formatCount(step.value)}</p>
              <p className="mt-1 text-xs text-muted">{share === null ? step.note : `${formatPercent(share * 100)} of the step before`}</p>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

function SpendWeeks({
  comparison,
  scatter,
}: {
  comparison: SpendComparison
  scatter: { start: string; adSpend: number; revenue: number; orders: number }[]
}) {
  const lower = comparison.groups.find((g) => g.key === 'lower')
  const higher = comparison.groups.find((g) => g.key === 'higher')
  const none = comparison.groups.find((g) => g.key === 'none')
  const enough = scatter.length >= 6 && lower && higher

  return (
    <section className="card space-y-4">
      <div>
        <h2 className="font-semibold">Do bigger-spend weeks sell more?</h2>
        {enough && comparison.medianSpend !== null && (
          <p className="mt-1 text-sm text-ink-soft">
            Weeks with more than {formatUsd(comparison.medianSpend)} of ads averaged Rs {formatAmount(higher.avgRevenue)} in sales,
            against Rs {formatAmount(lower.avgRevenue)} in weeks with less
            {none ? ` and Rs ${formatAmount(none.avgRevenue)} in weeks with no ads` : ''}.
          </p>
        )}
      </div>
      {!enough ? (
        <p className="py-6 text-center text-sm text-muted">
          Pick a longer range: this needs at least six full weeks, some with more ad spend and some with less.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <div className="table-shell">
            <table>
              <thead>
                <tr>
                  <th>Weeks with</th>
                  <th className="text-right">Weeks</th>
                  <th className="text-right">Ad spend</th>
                  <th className="text-right">Sales</th>
                  <th className="text-right">Orders</th>
                  <th className="text-right">Conversations</th>
                  <th className="text-right">Sales the week after</th>
                </tr>
              </thead>
              <tbody>
                {comparison.groups.map((group) => (
                  <tr key={group.key}>
                    <td className="text-ink">{group.label}</td>
                    <td className="text-right tabular-nums text-ink-soft">{group.weeks}</td>
                    <td className="text-right tabular-nums text-ink-soft">{formatUsd(group.avgSpend)}</td>
                    <td className="text-right tabular-nums text-ink-soft">{formatAmount(group.avgRevenue)}</td>
                    <td className="text-right tabular-nums text-ink-soft">{group.avgOrders.toFixed(1)}</td>
                    <td className="text-right tabular-nums text-ink-soft">{formatCount(group.avgConversations)}</td>
                    <td className="text-right tabular-nums text-ink-soft">
                      {group.avgNextWeekRevenue === null ? '—' : formatAmount(group.avgNextWeekRevenue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="border-t border-line px-5 py-3 text-xs text-muted">
              Averages per full week. Busy seasons, new products and sales also move these numbers, so read this as a pattern, not proof that ads caused the sales.
            </p>
          </div>
          <div>
            <p className="mb-1 text-xs text-muted">Each dot is one week: ad spend across, sales (Rs) up.</p>
            <SpendScatter points={scatter} />
          </div>
        </div>
      )}
    </section>
  )
}

function MonthTable({ months }: { months: Bucket[] }) {
  return (
    <section className="table-shell">
      <h2 className="border-b border-line px-5 py-3 font-semibold text-ink">By month</h2>
      <div className="overflow-x-auto">
        <table>
          <thead>
            <tr>
              <th>Month</th>
              <th className="text-right">Ad spend</th>
              <th className="text-right">Sales</th>
              <th className="text-right">Sales per $1</th>
              <th className="text-right">Orders</th>
              <th className="text-right">Website</th>
              <th className="text-right">By staff</th>
              <th className="text-right">New customers</th>
              <th className="text-right">Conversations</th>
              <th className="text-right">Per conversation</th>
              <th className="text-right">Per new customer</th>
            </tr>
          </thead>
          <tbody>
            {[...months].reverse().map((month) => {
              const perDollar = ratio(month.revenue, month.adSpend)
              return (
                <tr key={month.start}>
                  <td className="whitespace-nowrap text-ink">{monthName(month.start)}</td>
                  <td className="text-right tabular-nums text-ink-soft">{formatUsd(month.adSpend)}</td>
                  <td className="text-right tabular-nums text-ink-soft">{formatAmount(month.revenue)}</td>
                  <td className="text-right tabular-nums text-ink-soft">{perDollar === null ? '—' : formatAmount(perDollar)}</td>
                  <td className="text-right tabular-nums text-ink-soft">{formatCount(month.orders)}</td>
                  <td className="text-right tabular-nums text-ink-soft">{formatCount(month.websiteOrders)}</td>
                  <td className="text-right tabular-nums text-ink-soft">{formatCount(month.staffOrders)}</td>
                  <td className="text-right tabular-nums text-ink-soft">{formatCount(month.newCustomers)}</td>
                  <td className="text-right tabular-nums text-ink-soft">{formatCount(month.conversations)}</td>
                  <td className="text-right tabular-nums text-ink-soft">{usdOrDash(ratio(month.adSpend, month.conversations))}</td>
                  <td className="text-right tabular-nums text-ink-soft">{usdOrDash(ratio(month.adSpend, month.newCustomers))}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function Notes() {
  return (
    <section className="card space-y-1 text-xs text-muted">
      <p>Ad figures come from Meta every 6 hours, and Meta can revise the last 28 days.</p>
      <p>
        Conversations are messages Meta links to a boost within 7 days of someone seeing it. &ldquo;Orders Meta counts&rdquo; is Meta&apos;s own estimate and
        isn&apos;t matched to Blanxer orders.
      </p>
      <p>Website and staff orders come from Blanxer&apos;s channel. Orders entered outside Blanxer are in neither.</p>
    </section>
  )
}
