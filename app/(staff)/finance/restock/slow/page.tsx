import type { Metadata } from 'next'
import { requireUser } from '@/lib/auth/requireUser'
import { getLineFacts, getRestockRows } from '@/lib/reports/cachedReports'
import { nepalToday } from '@/lib/nepalTime'
import { stockValue } from '@/lib/restock/phones'
import { LONG_SLOW_AFTER_DAYS, SLOW_AFTER_DAYS, discountRoom, lastSaleByName, slowStyles, slowTotal } from '@/lib/restock/slowStock'
import { formatCount, formatRupees } from '@/lib/format'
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
  const room = discountRoom(styles)

  return (
    <div className="page space-y-6">
      <div>
        <div className="flex items-center gap-1.5">
          <h1 className="text-2xl font-bold text-ink">Slow stock</h1>
          <PageNotes
            notes={[
              `A style is slow when it is in stock and hasn't sold for ${SLOW_AFTER_DAYS} days. Products listed in Blanxer more recently than that are left out.`,
              "Blanxer doesn't say when stock arrived, so a style restocked lately can still be listed here.",
              'Sales are matched by Blanxer listing, then by design, colour and phone. A style sold only under a different name shows as no sale on record.',
              'Cost is the number left times the cost in Blanxer. Units with no cost entered are counted but add no money.',
              'Room to discount compares the full price with the cost of the case only. Packaging, ads and delivery come out of it too.',
              'By phone, a case that fits several phones is under each of them, so the phones add up to more than the total.',
            ]}
          />
        </div>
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
            <StatTile label="Units" value={formatCount(slow.units)} note={`${formatCount(slow.styles)} styles`} />
            <StatTile label="At full price" value={formatRupees(Math.round(room.fullPrice))} note="If every one sold" />
            <StatTile label="Room to discount" value={room.percent === null ? '—' : `Up to ${Math.floor(room.percent)}%`} note="On average, before selling below cost" />
          </div>
          <SlowStockBoard
            styles={styles}
            stockCost={all.cost}
            ages={[
              { key: 'recent', label: `${SLOW_AFTER_DAYS} to ${LONG_SLOW_AFTER_DAYS} days ago` },
              { key: 'long', label: `Over ${LONG_SLOW_AFTER_DAYS} days ago` },
              { key: 'none', label: 'No sale on record' },
            ]}
          />
        </>
      )}
    </div>
  )
}
