import { MIN_SOLD, MIN_STOCK, REST_DAYS, SALES_DAYS, type BoostIdea, type WhyNot } from '@/lib/ads/boostNext'
import { GENDER_LABEL } from '@/lib/ads/audience'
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

function targetText({ target }: BoostIdea): string {
  if (!target) return 'Too few results to say'
  return `${target.gender ? GENDER_LABEL[target.gender] : 'Women and men'}${target.ages ? `, ${target.ages}` : ''}`
}

function targetReason({ target }: BoostIdea): string | null {
  if (!target) return null
  const other = target.gender === 'male' ? 'women' : 'men'
  const why = target.gender === null ? 'Both cost about the same' : target.cheaperBy === 1 ? `No conversations from ${other}` : `${Math.round(target.cheaperBy! * 100)}% less for each conversation than ${other}`
  return target.from === 'all' ? `${why}, going by all boosts` : why
}

function takeaway(ready: BoostIdea[]): string {
  const [top] = ready
  return `${top.name} makes ${profit(top)} on each one, the most of the designs ready to boost, with ${formatCount(top.stock)} in stock. This list counts back from today, whatever dates are picked above.`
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
    <div className={`table-shell ${scrolls ? 'max-h-96 overflow-y-auto' : 'overflow-x-auto'}`}>
      <table>
        <thead>
          <tr>
            <th>Design</th>
            <th className="max-xl:hidden">Target</th>
            <th className="num">Profit each</th>
            <th className="num max-xl:hidden">Sold in {SALES_DAYS} days</th>
            <th className="num">In stock</th>
            <th className="num max-xl:hidden">Per conversation</th>
            <th className="num max-xl:hidden">Last boosted</th>
          </tr>
        </thead>
        <tbody>
          {ideas.map((idea) => (
            <tr key={idea.name}>
              <td className="text-ink">
                {idea.name}
                {idea.whyNot && <span className="block text-xs text-ink-soft">{REASON[idea.whyNot]}</span>}
                {!idea.whyNot && idea.phones.length > 0 && <span className="block text-xs text-muted">Best-selling phones in stock: {idea.phones.join(', ')}</span>}
                <span className="mt-1 block text-xs font-semibold text-ink-soft xl:hidden">Target: {targetText(idea)}</span>
                <span className="block text-xs text-muted xl:hidden">{targetReason(idea)}</span>
                <span className="mt-1 block text-xs text-muted xl:hidden">
                  {formatCount(idea.sold)} sold. {idea.lastBoosted ? `Last boosted ${formatDate(idea.lastBoosted)}` : 'No boost names it'}{idea.costPerConversation !== null && `, ${perConversation(idea)} a conversation`}
                </span>
              </td>
              <td className="text-ink max-xl:hidden">{targetText(idea)}<span className="block text-xs text-muted">{targetReason(idea)}</span></td>
              <td className="num font-semibold text-ink">{profit(idea)}</td>
              <td className="num text-ink-soft max-xl:hidden">{formatCount(idea.sold)}</td>
              <td className="num text-ink-soft">{formatCount(idea.stock)}</td>
              <td className="num text-ink-soft max-xl:hidden">{perConversation(idea)}</td>
              <td className="num whitespace-nowrap text-ink-soft max-xl:hidden">{lastBoosted(idea)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
