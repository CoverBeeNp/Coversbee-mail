import type { Metadata } from 'next'
import { createServiceClient } from '@/lib/supabase/server'
import { requireUser } from '@/lib/auth/requireUser'
import { loadRestockInfo } from '@/lib/restock/loadRestock'
import { adConversationsByDesign, designSummaries } from '@/lib/restock/restock'
import { getAdDesigns, getAdResults, getRestockRows } from '@/lib/reports/cachedReports'
import { addDays } from '@/lib/meta/syncAds'
import { formatAmount, formatCount } from '@/lib/format'
import { StatTile } from '../../StatTile'
import { RestockSettingsForm } from './RestockSettingsForm'
import { DesignTable } from './DesignTable'
import { VariantTable } from './VariantTable'

export const metadata: Metadata = { title: 'Restock' }

export const dynamic = 'force-dynamic'

function nepalToday(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kathmandu', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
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
  const outSelling = rows.filter((row) => row.status === 'out').length

  return (
    <div className="page space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-ink">Restock</h1>
        <p className="mt-1 text-sm text-muted">
          What to order from suppliers, worked out from Blanxer&apos;s stock and the last 90 days of sales.
          {stockReadAt ? ` Stock as of ${readTime(stockReadAt)}.` : ' Stock appears after the next Blanxer sync.'}
        </p>
      </div>

      {rows.length === 0 ? (
        <div className="card">
          <p className="text-sm text-muted">No stock read yet. It&apos;s read from Blanxer on every sync, so press Sync or wait for the next scheduled one.</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatTile label="Variants to order" value={formatCount(toOrder.length)} note={`${formatCount(rows.length)} variants in Blanxer`} />
            <StatTile label="Units to order" value={formatCount(units)} />
            <StatTile label="Out of stock and selling" value={formatCount(outSelling)} note="Sold in the last 90 days, none left" />
            <StatTile
              label="Order cost"
              value={`Rs ${formatAmount(cost)}`}
              note={withoutCost > 0 ? `${formatCount(withoutCost)} ${withoutCost === 1 ? 'variant has' : 'variants have'} no cost in Blanxer` : 'At Blanxer cost prices'}
            />
          </div>

          <RestockSettingsForm settings={settings} />
          <DesignTable designs={designs} />
          <VariantTable rows={rows} />
        </>
      )}

      <section className="card space-y-1 text-xs text-muted">
        <p>
          Sales speed is half the last 30 days&apos; pace and half the last 90 days&apos; (a shorter window for products listed recently), counting delivered
          and open orders, less returns.
        </p>
        <p>
          A variant is due for reordering when its stock lasts no longer than the lead time plus the safety weeks. The amount covers the lead time, the
          cover weeks and the safety weeks, less the stock on hand, rounded up.
        </p>
        <p>Sales are matched to stock by Blanxer variant, so orders entered outside Blanxer don&apos;t count.</p>
      </section>
    </div>
  )
}
