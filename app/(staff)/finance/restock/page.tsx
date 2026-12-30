import type { Metadata } from 'next'
import { createServiceClient } from '@/lib/supabase/server'
import { requireUser } from '@/lib/auth/requireUser'
import { loadRestockInfo } from '@/lib/restock/loadRestock'
import { adConversationsByDesign, byUrgency, designSummaries, profitLost, restockCsv } from '@/lib/restock/restock'
import { getAdDesigns, getAdResults, getRestockRows } from '@/lib/reports/cachedReports'
import { addDays } from '@/lib/meta/syncAds'
import { formatAmount, formatCount } from '@/lib/format'
import { PageNotes } from '../../PageNotes'
import { StatTile } from '../../StatTile'
import { ExportCsvButton } from '../ExportCsvButton'
import { DesignTable } from './DesignTable'
import { LostProfit } from './LostProfit'
import { RestockBoard } from './RestockBoard'

export const metadata: Metadata = { title: 'Restock' }

export const dynamic = 'force-dynamic'

function nepalToday(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kathmandu', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
}

function weeks(count: number): string {
  return `${formatAmount(count)} ${count === 1 ? 'week' : 'weeks'}`
}

function readTime(iso: string): string {
  return new Date(iso).toLocaleString('en-US', { timeZone: 'Asia/Kathmandu', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
}

export default async function RestockPage() {
  await requireUser()
  const supabase = createServiceClient()

  // Boosts in the last 30 days, to show which designs ads are pushing now.
  // Optional: the page works without them.
  const adConversationsLoad = Promise.all([getAdResults(), getAdDesigns()])
    .then(([results, designs]) => adConversationsByDesign(results, designs, addDays(nepalToday(), -29)))
    .catch(() => new Map<string, number>())

  let restock
  try {
    const [rows, info] = await Promise.all([getRestockRows(), loadRestockInfo(supabase)])
    restock = { rows, ...info }
  } catch (error) {
    return (
      <div className="page space-y-6">
        <h1 className="text-2xl font-bold text-ink">Restock</h1>
        <div className="card text-sm">
          <p className="text-negative">Couldn&apos;t load stock: {(error as Error).message}</p>
        </div>
      </div>
    )
  }

  const adConversations = await adConversationsLoad
  const { rows, settings, stockReadAt } = restock
  const designs = designSummaries(rows, adConversations)
  const toOrder = rows.filter((row) => row.order_qty > 0)
  const units = toOrder.reduce((sum, row) => sum + row.order_qty, 0)
  const cost = toOrder.reduce((sum, row) => sum + (row.order_cost ?? 0), 0)
  const withoutCost = toOrder.filter((row) => row.order_cost === null).length
  const soldOut = rows.filter((row) => row.status === 'out').sort(byUrgency)
  const lost = Math.round(soldOut.reduce((sum, row) => sum + (profitLost(row) ?? 0), 0))

  return (
    <div className="page space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-1.5">
            <h1 className="text-2xl font-bold text-ink">Restock</h1>
            <PageNotes
              notes={[
                `Order amounts cover ${weeks(settings.lead_weeks)} for the order to arrive, ${weeks(settings.cover_weeks)} of sales after that and ${weeks(settings.safety_weeks)} spare, less the stock on hand, rounded up.`,
                `A style is due when its stock would run out within ${weeks(settings.lead_weeks + settings.safety_weeks)}: the time to arrive plus the spare.`,
                "Sales speed is half the last 30 days' pace and half the last 90 days' (a shorter window for products listed recently), counting delivered and open orders, less returns.",
                "Profit lost a week is a sold-out style's sales speed times its price less its cost in Blanxer. It's a rough guide: some buyers take another colour instead, and a style that ran out a while ago looks slower than it was. Sold-out styles are listed by it, here and in the exported order.",
                'A case that fits several phones is listed under each of them, so the phones add up to more than the totals at the top.',
                "Sales are matched to stock by Blanxer variant, so orders entered outside Blanxer don't count.",
              ]}
            />
          </div>
          <p className="mt-1 text-sm text-muted">
            What to order from suppliers, worked out from Blanxer&apos;s stock and the last 90 days of sales.
            {stockReadAt ? ` Stock as of ${readTime(stockReadAt)}.` : ' Stock appears after the next Blanxer sync.'}
          </p>
          <p className="mt-1 text-sm text-ink-soft">
            Amounts allow {weeks(settings.lead_weeks)} for delivery, {weeks(settings.cover_weeks)} of sales and {weeks(settings.safety_weeks)} spare.
          </p>
        </div>
        {toOrder.length > 0 && <ExportCsvButton filename={`restock-${nepalToday()}.csv`} csv={restockCsv(rows)} label="Export the whole order" />}
      </div>

      {rows.length === 0 ? (
        <div className="card">
          <p className="text-sm text-muted">No stock read yet. It&apos;s read from Blanxer on every sync, so press Sync or wait for the next scheduled one.</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatTile label="Styles to order" value={formatCount(toOrder.length)} note={`${formatCount(rows.length)} listed in Blanxer`} />
            <StatTile label="Units to order" value={formatCount(units)} />
            <StatTile label="Out of stock and selling" value={formatCount(soldOut.length)} note={lost > 0 ? `About Rs ${formatAmount(lost)} of profit lost a week` : 'Sold in the last 90 days, none left'} />
            <StatTile
              label="Order cost"
              value={`Rs ${formatAmount(cost)}`}
              note={withoutCost > 0 ? `${formatCount(withoutCost)} ${withoutCost === 1 ? 'style has' : 'styles have'} no cost in Blanxer` : 'At Blanxer cost prices'}
            />
          </div>

          {soldOut.length > 0 && <LostProfit rows={soldOut} />}
          <RestockBoard rows={rows} />
          <DesignTable designs={designs} />
        </>
      )}
    </div>
  )
}
