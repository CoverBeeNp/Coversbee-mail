import type { Metadata } from 'next'
import { requireUser } from '@/lib/auth/requireUser'
import { getLineFacts, getRestockRows } from '@/lib/reports/cachedReports'
import { nepalToday } from '@/lib/metrics/dailyMetrics'
import { stockValue } from '@/lib/restock/phones'
import { LONG_SLOW_AFTER_DAYS, SLOW_AFTER_DAYS, lastSaleByName, slowStyles, slowTotal } from '@/lib/restock/slowStock'
import { formatCount, formatPercent, formatRupees } from '@/lib/format'
import { PageNotes } from '../../../PageNotes'
import { StatTile } from '../../../StatTile'
import { SlowStockBoard } from './SlowStockBoard'

export const metadata: Metadata = { title: 'Slow stock' }

export const dynamic = 'force-dynamic'

export default async function SlowStockPage() {
  await requireUser()
  const [rows, lines] = await Promise.all([getRestockRows(), getLineFacts()])
  const styles = slowStyles(rows, lastSaleByName(lines), nepalToday(new Date()))
  const all = stockValue(rows)
  const slow = slowTotal(styles)
  const none = slowTotal(styles.filter((s) => s.age === 'none'))

  return (
    <div className="page space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-ink">Slow stock</h1>
        <p className="mt-1 max-w-prose text-sm text-muted">
          Cases you hold that haven&apos;t sold in the last {SLOW_AFTER_DAYS} days. Discount them, bundle them, or leave them out of the next order.
        </p>
      </div>

      {styles.length === 0 ? (
        <p className="card text-sm text-muted">
          {rows.length === 0 ? 'No stock read yet. Press Sync, or wait for the next scheduled one.' : `Everything in stock has sold in the last ${SLOW_AFTER_DAYS} days.`}
        </p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatTile
              label="Money in slow stock"
              value={formatRupees(Math.round(slow.cost))}
              note={slow.unitsWithoutCost > 0 ? `${formatCount(slow.unitsWithoutCost)} units have no cost in Blanxer` : 'At Blanxer cost prices'}
            />
            <StatTile label="Share of all stock" value={all.cost > 0 ? formatPercent((slow.cost / all.cost) * 100) : '—'} note={`Of ${formatRupees(Math.round(all.cost))} on hand`} />
            <StatTile label="Units" value={formatCount(slow.units)} note={`${formatCount(slow.styles)} styles`} />
            <StatTile label="No sale on record" value={formatRupees(Math.round(none.cost))} note={`${formatCount(none.styles)} styles`} />
          </div>
          <SlowStockBoard
            styles={styles}
            ages={[
              { key: 'recent', label: `${SLOW_AFTER_DAYS} to ${LONG_SLOW_AFTER_DAYS} days ago` },
              { key: 'long', label: 'Longer ago' },
              { key: 'none', label: 'No sale on record' },
            ]}
          />
        </>
      )}

      <PageNotes
        notes={[
          `A style is slow when it is in stock and hasn't sold for ${SLOW_AFTER_DAYS} days. Products listed in Blanxer more recently than that are left out.`,
          "Blanxer doesn't say when stock arrived, so a style restocked lately can still be listed here.",
          'Sales are matched by Blanxer listing, then by design, colour and phone. A style sold only under a different name shows as no sale on record.',
          'Cost is the number left times the cost in Blanxer. Units with no cost entered are counted but add no money.',
          'By phone, a case that fits several phones is under each of them, so the phones add up to more than the total.',
        ]}
      />
    </div>
  )
}
