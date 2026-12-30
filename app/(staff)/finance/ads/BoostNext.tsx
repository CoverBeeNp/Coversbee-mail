import { MIN_SOLD, MIN_STOCK, REST_DAYS, SALES_DAYS, type BoostIdea, type WhyNot } from '@/lib/ads/boostNext'
import { formatCount, formatDate, formatRupees, formatUsd } from '@/lib/format'
import { ChartCard } from '../../charts/parts'

const REASON: Record<WhyNot, string> = {
  few_sales: `Fewer than ${MIN_SOLD} sold in ${SALES_DAYS} days`,
  low_stock: `Fewer than ${MIN_STOCK} left`,
  no_cost: 'No cost in Blanxer, so its profit is unknown',
  no_profit: 'Sells for no more than it costs',
  boosted_lately: `Boosted in the last ${REST_DAYS} days`,
  costly: 'Conversations cost much more than average',
}

const profit = (idea: BoostIdea) => (idea.profitEach === null ? '—' : formatRupees(Math.round(idea.profitEach)))
const perConversation = (idea: BoostIdea) => (idea.costPerConversation === null ? '—' : formatUsd(idea.costPerConversation))
const lastBoosted = (idea: BoostIdea) => (idea.lastBoosted ? formatDate(idea.lastBoosted) : 'No boost names it')

function takeaway(ready: BoostIdea[]): string {
  const [top] = ready
  return `${top.name} makes ${profit(top)} on each one, the most of the designs ready to boost, with ${formatCount(top.stock)} in stock.`
}

export function BoostNext({ ideas }: { ideas: BoostIdea[] }) {
  const ready = ideas.filter((idea) => idea.whyNot === null)
  const others = ideas.filter((idea) => idea.whyNot !== null)
  return (
    <ChartCard title="What to boost next" takeaway={ready.length > 0 ? takeaway(ready) : 'No design is ready to boost right now.'}>
      {ready.length > 0 && <Ideas ideas={ready} />}
      {others.length > 0 && (
        <details className={ready.length > 0 ? 'mt-4' : undefined}>
          <summary className="text-link cursor-pointer text-sm">Why not the others ({formatCount(others.length)})</summary>
          <div className="mt-3"><Ideas ideas={others} scrolls /></div>
        </details>
      )}
    </ChartCard>
  )
}

function Ideas({ ideas, scrolls = false }: { ideas: BoostIdea[]; scrolls?: boolean }) {
  return (
    <div className={`table-shell ${scrolls ? 'max-h-96 overflow-y-auto' : ''}`}>
      <table>
        <thead>
          <tr>
            <th>Design</th>
            <th className="num">Profit each</th>
            <th className="num max-md:hidden">Sold in {SALES_DAYS} days</th>
            <th className="num">In stock</th>
            <th className="num max-md:hidden">Ad cost per conversation</th>
            <th className="num max-md:hidden">Last boosted</th>
          </tr>
        </thead>
        <tbody>
          {ideas.map((idea) => (
            <tr key={idea.name}>
              <td className="text-ink">
                {idea.name}
                {idea.whyNot && <span className="block text-xs text-ink-soft">{REASON[idea.whyNot]}</span>}
                {!idea.whyNot && idea.phones.length > 0 && <span className="block text-xs text-muted">Best-selling phones in stock: {idea.phones.join(', ')}</span>}
                <span className="block text-xs text-muted md:hidden">
                  {formatCount(idea.sold)} sold. {idea.lastBoosted ? `Last boosted ${formatDate(idea.lastBoosted)}` : 'No boost names it'}{idea.costPerConversation !== null && `, ${perConversation(idea)} a conversation`}
                </span>
              </td>
              <td className="num font-semibold text-ink">{profit(idea)}</td>
              <td className="num text-ink-soft max-md:hidden">{formatCount(idea.sold)}</td>
              <td className="num text-ink-soft">{formatCount(idea.stock)}</td>
              <td className="num text-ink-soft max-md:hidden">{perConversation(idea)}</td>
              <td className="num whitespace-nowrap text-ink-soft max-md:hidden">{lastBoosted(idea)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
