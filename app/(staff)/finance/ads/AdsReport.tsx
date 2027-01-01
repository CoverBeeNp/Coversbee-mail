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
  DAILY_TREND_MAX_DAYS,
  type AdTotals,
  type Bucket,
  type SpendComparison,
  type AdResultRow,
} from '@/lib/ads/adInsights'
import { AGE_SHARE, CLEAR_DIFFERENCE, MIN_CONVERSATIONS, audienceByDesign, type AudienceRow } from '@/lib/ads/audience'
import { COSTLY, MIN_SOLD, MIN_STOCK, REST_DAYS, SALES_DAYS, type BoostIdea } from '@/lib/ads/boostNext'
import { RUNNING_MAX_AGE_MINUTES } from '@/lib/ads/loadRunningAds'
import { AVERAGE_DAYS, JUDGE_AFTER_DAYS, TOO_DEAR } from '@/lib/ads/runningBoosts'
import { unitsByDesign, type DesignLine } from '@/lib/ads/designSales'
import { CHART } from '@/lib/chartTheme'
import { REFRESH_DAYS } from '@/lib/meta/syncAds'
import { MIN_UNITS, captionOf, designKey } from '@/lib/ads/matchProduct'
import type { AdDesign } from '@/lib/ads/loadAds'
import { formatAmount, formatCount, formatPercent, formatRupees, formatUsd } from '@/lib/format'
import { BarList, ChartCard } from '../../charts/parts'
import { PageNotes } from '../../PageNotes'
import { StatTile } from '../../StatTile'
import { DateRangeFilter } from '../DateRangeFilter'
import { AdCostChart, AdTrendCharts } from './AdTrendCharts'
import { BoostNext } from './BoostNext'
import { RunningBoosts, type RunningNow } from './RunningBoosts'
import { SpendScatter, type ScatterPoint } from './SpendScatter'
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
  lines = null,
  ideas = null,
  running = null,
  from,
  to,
}: {
  metricRows: DailyMetric[]
  adRows: AdResultRow[]
  // Null until migration 0022 is in place.
  audience?: { audienceRows: AudienceRow[]; adDesigns: AdDesign[] } | null
  // Order lines, for units sold per design. Null if they couldn't be read.
  lines?: DesignLine[] | null
  // What to boost next. Null if its orders, stock or captions couldn't be read.
  ideas?: BoostIdea[] | null
  // Null when Meta isn't connected.
  running?: RunningNow | null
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
  const designNames = audience ? Object.fromEntries(audience.adDesigns.map((ad) => [ad.ad_id, ad.product_name])) : null
  const designByAd = new Map((audience?.adDesigns ?? []).map((ad) => [ad.ad_id, ad]))
  const byDesign = audience ? audienceByDesign(audience.audienceRows, from, to) : null
  const units = lines && unitsByDesign(lines, from, to)
  const soldByDesign = units && byDesign ? Object.fromEntries(byDesign.designs.flatMap(({ product }) => (product ? [[product, units.get(designKey(product) ?? '') ?? 0]] : []))) : null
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
        <div className="flex items-center gap-1.5">
          <h1 className="text-2xl font-bold text-ink">Ads &amp; sales</h1>
          <Notes />
        </div>
        <p className="mt-1 text-sm text-muted">
          Instagram boosts and what sold alongside them. Ad spend is in US dollars, as Meta bills it; sales are in rupees.
        </p>
      </div>

      <DateRangeFilter from={from} to={to} basePath="/finance/ads" />

      {totals.adSpend === 0 && totals.orders === 0 ? (
        <>
          <div className="card">
            <p className="text-sm text-muted">No ad spend or orders {hasFilter ? 'in this range' : 'yet'}.</p>
          </div>
          {running && <RunningBoosts running={running} designs={designNames} />}
        </>
      ) : (
        <>
          <Headline totals={totals} />
          {trend.length > 0 && <AdTrendCharts data={trend} unit={unit} />}
          {byDesign && <AudienceSection designs={byDesign.designs} unmatched={unmatched} soldByDesign={soldByDesign} />}
          <Funnel totals={totals} deepConversations={deepConversations} />
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            {/* Single weeks jump about, so months are used once there are three. */}
            {trend.length > 0 && <AdCostChart data={months.length >= 3 ? months : trend} unit={months.length >= 3 ? 'month' : unit} />}
            <SpendWeeks comparison={comparison} scatter={scatter} />
          </div>
          {running && <RunningBoosts running={running} designs={designNames} hasIdeas={Boolean(ideas?.length)} />}
          {ideas && ideas.length > 0 && <div id="boost-next" className="scroll-mt-6"><BoostNext ideas={ideas} /></div>}
          <BoostTable
            boosts={boosts}
            designs={designNames}
          />
          <MonthTable months={months} />
        </>
      )}
    </div>
  )
}

function Headline({ totals }: { totals: AdTotals }) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <StatTile label="Ad spend" value={formatUsd(totals.adSpend)} note={`${usdOrDash(totals.costPerOrder)} for every order, ${usdOrDash(totals.costPerNewCustomer)} for every new customer`} />
      <StatTile label="Sales" value={formatRupees(totals.revenue)} note={`${formatCount(totals.orders)} orders, ${formatCount(totals.newCustomers)} new customers`} />
      <StatTile
        label="Sales per $1 of ads"
        value={totals.revenuePerDollar === null ? '—' : formatRupees(Math.round(totals.revenuePerDollar))}
        note="All sales, not only those from ads"
      />
      <StatTile label="Cost per conversation" value={usdOrDash(totals.costPerConversation)} note={`${formatCount(totals.conversations)} started`} />
    </div>
  )
}

// The steps run from millions down to hundreds, so bars of the counts would
// hide the later ones. The bars show how many carry on from the step before.
function Funnel({ totals, deepConversations }: { totals: AdTotals; deepConversations: number }) {
  const steps = [
    { label: 'Views', value: totals.impressions, note: 'Times a boosted post was shown' },
    { label: 'Clicks', value: totals.clicks, note: 'On the post, profile or link' },
    { label: 'Conversations', value: totals.conversations, note: 'Someone messaged after a boost' },
    { label: 'Real conversations', value: deepConversations, note: 'The customer sent 3 or more messages' },
    { label: 'Orders Meta counts', value: totals.metaOrders, note: "Meta's own estimate" },
  ]
  return (
    <ChartCard title="From boost to order" takeaway="What share of people go on to each step, and what each one costs in ads.">
      <div className="table-shell">
        <table>
          <thead>
            <tr>
              <th>Step</th>
              <th className="num max-md:hidden">How many</th>
              <th className="w-2/5">Carried on<span className="max-md:hidden"> from the step before</span></th>
              <th className="num"><span className="max-md:hidden">Ad cost each</span><span className="md:hidden">Each</span></th>
            </tr>
          </thead>
          <tbody>
            {steps.map((step, i) => {
              const share = i > 0 ? ratio(step.value, steps[i - 1].value) : null
              return (
                <tr key={step.label}>
                  <td className="text-ink">{step.label}<span className="block font-semibold tabular-nums md:hidden">{formatCount(step.value)}</span><span className="block text-xs text-muted max-md:hidden">{step.note}</span></td>
                  <td className="num font-semibold text-ink max-md:hidden">{formatCount(step.value)}</td>
                  <td>
                    {share === null ? <span className="text-muted">—</span> : (
                      <span className="flex items-center gap-3 max-sm:flex-col max-sm:items-start max-sm:gap-1">
                        <span className="w-14 shrink-0 tabular-nums text-ink-soft">{formatPercent(share * 100)}</span>
                        <span className="h-3 w-full rounded bg-line"><span className="block h-3 rounded" style={{ width: `${Math.min(100, Math.max(1, share * 100))}%`, backgroundColor: CHART.ads }} /></span>
                      </span>
                    )}
                  </td>
                  <td className="num text-ink-soft">{i === 0 ? <>{usdOrDash(totals.costPerThousandViews)}<span className="block text-xs text-muted">per 1,000</span></> : usdOrDash(ratio(totals.adSpend, step.value))}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </ChartCard>
  )
}

function SpendWeeks({ comparison, scatter }: { comparison: SpendComparison; scatter: ScatterPoint[] }) {
  const lower = comparison.groups.find((g) => g.key === 'lower')
  const higher = comparison.groups.find((g) => g.key === 'higher')
  const none = comparison.groups.find((g) => g.key === 'none')
  const enough = scatter.length >= 6 && lower && higher && comparison.medianSpend !== null

  return (
    <ChartCard
      title="Do bigger-spend weeks sell more?"
      takeaway={enough && `Weeks with more than ${formatUsd(comparison.medianSpend!)} of ads averaged ${formatRupees(Math.round(higher.avgRevenue))} in sales, against ${formatRupees(Math.round(lower.avgRevenue))} in weeks with less${none ? ` and ${formatRupees(Math.round(none.avgRevenue))} in weeks with no ads` : ''}.`}
      empty={!enough && 'Pick a longer range: this needs at least six full weeks, some with more ad spend and some with less.'}
      table={{
        columns: ['Weeks with', 'Weeks', 'Ad spend', 'Sales (Rs)', 'Orders', 'Conversations', 'Sales the week after (Rs)'],
        rows: comparison.groups.map((g) => [g.label, g.weeks, formatUsd(g.avgSpend), formatAmount(Math.round(g.avgRevenue)), g.avgOrders.toFixed(1), formatCount(g.avgConversations), g.avgNextWeekRevenue === null ? '—' : formatAmount(Math.round(g.avgNextWeekRevenue))]),
      }}
    >
      <p className="mb-1 text-sm text-ink-soft">Average sales in a week, in rupees</p>
      <BarList
        color={CHART.revenue}
        rows={comparison.groups.map((g) => ({ label: g.label, value: g.avgRevenue, display: formatAmount(Math.round(g.avgRevenue)), detail: `${g.weeks} weeks${g.avgSpend > 0 ? `, about ${formatUsd(g.avgSpend)} each` : ''}` }))}
      />
      <p className="mb-1 mt-5 text-sm text-ink-soft">Each dot is one week. Sales go up, ad spend goes across.</p>
      <SpendScatter points={scatter} />
      <p className="mt-2 text-xs text-muted">Busy seasons, new products and sales also move these numbers, so this is a pattern, not proof that ads caused the sales.</p>
    </ChartCard>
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
              <th className="num">Ad spend</th>
              <th className="num">Sales</th>
              <th className="num max-md:hidden">Sales per $1</th>
              <th className="num">Orders</th>
              <th className="num max-md:hidden">Website</th>
              <th className="num max-md:hidden">By staff</th>
              <th className="num max-md:hidden">New customers</th>
              <th className="num">Conversations</th>
              <th className="num max-md:hidden">Per conversation</th>
              <th className="num max-md:hidden">Per new customer</th>
            </tr>
          </thead>
          <tbody>
            {[...months].reverse().map((month) => {
              const perDollar = ratio(month.revenue, month.adSpend)
              return (
                <tr key={month.start}>
                  <td className="whitespace-nowrap text-ink">{monthName(month.start)}</td>
                  <td className="num text-ink-soft">{formatUsd(month.adSpend)}</td>
                  <td className="num text-ink-soft">{formatAmount(month.revenue)}</td>
                  <td className="num text-ink-soft max-md:hidden">{perDollar === null ? '—' : formatAmount(perDollar)}</td>
                  <td className="num text-ink-soft">{formatCount(month.orders)}</td>
                  <td className="num text-ink-soft max-md:hidden">{formatCount(month.websiteOrders)}</td>
                  <td className="num text-ink-soft max-md:hidden">{formatCount(month.staffOrders)}</td>
                  <td className="num text-ink-soft max-md:hidden">{formatCount(month.newCustomers)}</td>
                  <td className="num text-ink-soft">{formatCount(month.conversations)}</td>
                  <td className="num text-ink-soft max-md:hidden">{usdOrDash(ratio(month.adSpend, month.conversations))}</td>
                  <td className="num text-ink-soft max-md:hidden">{usdOrDash(ratio(month.adSpend, month.newCustomers))}</td>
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
    <PageNotes
      notes={[
        `Ad figures come from Meta about every 6 hours, and each time the last ${REFRESH_DAYS} days are read again because Meta can revise them. Ad spend stays in US dollars.`,
        "Conversations are messages Meta links to a boost within 7 days of someone seeing it. “Orders Meta counts” is Meta's own estimate and isn't matched to Blanxer orders.",
        `Sales are orders less delivery charges, without cancelled or returned ones. Sales per $1 uses all of them, from ads or not.`,
        `Ranges of up to ${DAILY_TREND_MAX_DAYS} days are shown by day, longer ones by week.`,
        'Higher and lower spend weeks are split at the middle week, counting only full weeks with ads.',
        `Who to target is suggested only from ${MIN_CONVERSATIONS} conversations, and when one side costs at least ${Math.round(CLEAR_DIFFERENCE * 100)}% less.`,
        `A boost's design is read from its caption, among designs with at least ${MIN_UNITS} sold.`,
        `Boosts running now lists the boosts Meta has on and whose end hasn't passed, whatever dates are picked. Meta is asked at most every ${RUNNING_MAX_AGE_MINUTES} minutes. A boost that just started has no figures until the next sync.`,
        'Each running boost opens to its days, with the ad cost of a conversation and of an order. Those orders are the ones Meta counts, so one day can show none and still have sold.',
        `Time to stop shows when a running boost's conversations cost at least ${TOO_DEAR} times the last ${AVERAGE_DAYS} days' average, after ${JUDGE_AFTER_DAYS} counted days and enough spend to tell. The newest day is left out because Meta is still counting it. In this store's past boosts, one that starts dear stays dear.`,
        `What to boost next always counts back from today, not the dates picked. A design is ready with at least ${MIN_SOLD} sold in ${SALES_DAYS} days, at least ${MIN_STOCK} in stock, and no boost in the last ${REST_DAYS} days. Designs come in order of profit on each one.`,
        `Profit on each one is what the last ${SALES_DAYS} days' sales brought in less the cost in Blanxer, before ads, packaging and delivery. A design is left out as costly when its conversations cost over ${COSTLY} times the average, from ${MIN_CONVERSATIONS} conversations.`,
        `Whom to target comes from everyone who messaged after past boosts of that design, whatever the dates. It names women or men when their conversations cost at least ${Math.round(CLEAR_DIFFERENCE * 100)}% less, and the ages that brought at least ${Math.round(AGE_SHARE * 100)}% of the conversations. A design with fewer than ${MIN_CONVERSATIONS} conversations goes by all boosts together. These are people who messaged, not buyers.`,
        'Last boosted knows only boosts whose caption names the design. One boosted under a caption without its name looks as if it never was.',
        "Website and staff orders come from Blanxer's channel. Orders entered outside Blanxer are in neither.",
      ]}
    />
  )
}
