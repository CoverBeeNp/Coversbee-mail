import type { MonthlySummary } from '@/lib/analytics/monthly'
import { profitMarginPercent } from '@/lib/analytics/margin'
import Link from 'next/link'
import { changePercent, type PeriodTotals, type Range } from '@/lib/analytics/periodCompare'
import type { StockValue } from '@/lib/restock/phones'
import { formatCount, formatDate, formatMonthLong, formatPercent, formatRupees } from '@/lib/format'
import { StatTile, signedTone } from '../StatTile'

function formatRangeLabel(monthly: MonthlySummary[], hasFilter: boolean): string {
  if (!hasFilter) return 'All time'
  if (monthly.length === 1) return formatMonthLong(monthly[0].month)
  return `${formatMonthLong(monthly[0].month)} to ${formatMonthLong(monthly[monthly.length - 1].month)}`
}

// Tiles always sum across whatever range of months was passed in — "All
// time" (the default, no filter applied) sums the full history the same
// way "This year" sums just that year, rather than singling out the latest
// month, which would misleadingly look like a snapshot of "now" instead of
// the totals for the selected range.
export type InsightGroup = {
  title: string
  rows: { label: string; value: string; negative?: boolean; href?: string }[]
}

type Previous = PeriodTotals & { range: Range }

// "12% more than Nov 1 to Nov 25". Nothing when there was nothing then.
function changeNote(current: number, before: number): string | null {
  const change = changePercent(current, before)
  if (change === null) return null
  const size = Math.abs(change) >= 10 ? Math.round(Math.abs(change)) : Number(Math.abs(change).toFixed(1))
  return size === 0 ? 'About the same as before' : `${size}% ${change > 0 ? 'more' : 'less'} than before`
}

export function KpiTiles({
  monthly,
  hasFilter,
  groups,
  margin: productMargin,
  previous,
  stock,
}: {
  monthly: MonthlySummary[]
  hasFilter: boolean
  groups: InsightGroup[]
  margin: { marginPercent: number | null; costKnownPercent: number }
  // The same length of time just before the picked dates.
  previous: Previous | null
  // As of now, whatever dates are picked. Null when stock could not be read.
  stock: StockValue | null
}) {
  if (monthly.length === 0) {
    return (
      <div className="card">
        <p className="text-sm text-muted">
          No orders or expenses {hasFilter ? 'in this range' : 'yet'}. Sync from Blanxer or add an expense to see numbers here.
        </p>
      </div>
    )
  }

  const summary = monthly.reduce(
    (acc, m) => ({ revenue: acc.revenue + m.revenue, expenses: acc.expenses + m.expenses, profit: acc.profit + m.profit }),
    { revenue: 0, expenses: 0, profit: 0 }
  )

  const margin = profitMarginPercent(summary.revenue, summary.profit)

  return (
    <div>
      <p className="mb-3 text-sm text-muted">
        {formatRangeLabel(monthly, hasFilter)}
        {previous && `, compared with ${formatDate(previous.range.from)} to ${formatDate(previous.range.to)}`}
      </p>
      <div className="grid grid-cols-2 gap-3 max-lg:[&>:first-child]:col-span-2 lg:grid-cols-5">
        <StatTile label="Revenue" value={formatRupees(summary.revenue)} note={previous && changeNote(summary.revenue, previous.revenue)} />
        <StatTile label="Expenses" value={formatRupees(summary.expenses)} note={summary.expenses === 0 ? 'None entered for these dates' : previous && changeNote(summary.expenses, previous.expenses)} />
        <StatTile label="Profit" value={formatRupees(summary.profit)} tone={signedTone(summary.profit)} note={summary.expenses === 0 ? 'Before any expenses' : previous ? `${formatRupees(previous.profit)} before` : summary.revenue > 0 ? `${formatPercent(margin)} of revenue` : null} />
        <StatTile
          label="Kept from each Rs 100 sold"
          value={productMargin.marginPercent === null ? '—' : `Rs ${Math.round(productMargin.marginPercent)}`}
          note={productMargin.marginPercent === null ? 'No product costs entered' : `After paying for the case, before ads, salaries and other expenses. Cost known for ${Math.round(productMargin.costKnownPercent)}% of sales`}
        />
        <StatTile
          label="Stock on hand, at cost"
          value={stock ? formatRupees(Math.round(stock.cost)) : '—'}
          note={stock ? `${formatCount(stock.units)} units today${stock.unitsWithoutCost > 0 ? `, ${formatCount(stock.unitsWithoutCost)} with no cost in Blanxer` : ''}` : "Couldn't read stock"}
        />
      </div>
      <div className="mt-3 grid gap-3 md:grid-cols-3">
        {groups.map((group) => (
          <section key={group.title} className="rounded-xl border border-line bg-surface px-5 py-4">
            <h2 className="font-semibold text-ink">{group.title}</h2>
            <dl className="mt-2 space-y-1.5 text-sm">
              {group.rows.map((row) => (
                <div key={row.label} className="flex items-baseline justify-between gap-4">
                  <dt className="text-muted">{row.label}</dt>
                  <dd className={`font-semibold tabular-nums ${row.negative ? 'text-negative' : 'text-ink'}`}>{row.href ? <Link href={row.href} className="underline-offset-2 hover:underline">{row.value}</Link> : row.value}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </div>
  )
}
