import type { LineFact } from '@/lib/reports/cachedReports'
import { designName, phonesOf } from '@/lib/restock/phones'
import { splitOption, type RestockRow } from '@/lib/restock/restock'
import { ratio, type AdResultRow } from './adInsights'
import { audienceByDesign, MIN_CONVERSATIONS, targetOf, type AudienceRow, type Target } from './audience'
import type { AdDesign } from './loadAds'
import { designKey } from './matchProduct'

// Which case designs to boost next: they sell, they are in stock, and they
// haven't just been boosted. Ranked by profit on each one. Counts back from
// today, whatever dates the page shows.

export const SALES_DAYS = 90
// Fewer sales than this say little about a design or its profit.
export const MIN_SOLD = 5
// Fewer left than this could sell out during the boost.
export const MIN_STOCK = 10
export const REST_DAYS = 14
// Conversations this many times dearer than the average boost's rule a design out.
export const COSTLY = 1.5

const PHONES_SHOWN = 2

export type WhyNot = 'few_sales' | 'no_cost' | 'no_profit' | 'low_stock' | 'boosted_lately' | 'costly'

export type BoostIdea = {
  name: string
  // Average on each one sold, from lines whose cost is known.
  profitEach: number | null
  sold: number
  stock: number
  // The phones that sell most among those with stock left.
  phones: string[]
  // Over every boost whose caption names the design.
  costPerConversation: number | null
  lastBoosted: string | null
  // Whom to boost to. From every boost together when this design's own have too
  // few conversations, and null when even those do.
  target: (Target & { from: 'design' | 'all' }) | null
  whyNot: WhyNot | null
}

type Sums = { name: string; stock: number; phones: Map<string, number>; sold: number; costed: number; profit: number; spend: number; conversations: number; lastBoosted: string | null }

const num = (value: unknown) => Number(value ?? 0) || 0

function daysBefore(day: string, count: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) - count * 86_400_000).toISOString().slice(0, 10)
}

export function boostIdeas(input: { lines: LineFact[]; stock: RestockRow[]; ads: AdResultRow[]; adDesigns: AdDesign[]; audience: AudienceRow[]; today: string }): BoostIdea[] {
  // Only designs made for a phone and still in Blanxer: straps, chargers and
  // discontinued cases have nothing to boost.
  const designs = new Map<string, Sums>()
  for (const row of input.stock) {
    const key = designKey(row.product_name ?? '')
    const phones = phonesOf(splitOption(row.option_name).model)
    if (!key || phones.length === 0) continue
    const sum = designs.get(key) ?? { name: designName(row.product_name), stock: 0, phones: new Map(), sold: 0, costed: 0, profit: 0, spend: 0, conversations: 0, lastBoosted: null }
    sum.stock += Math.max(0, row.stock)
    if (row.stock > 0) for (const phone of phones) sum.phones.set(phone, (sum.phones.get(phone) ?? 0) + row.units_90)
    designs.set(key, sum)
  }

  const salesFrom = daysBefore(input.today, SALES_DAYS - 1)
  for (const line of input.lines) {
    if (!line.is_revenue || !line.order_day || line.order_day < salesFrom) continue
    const sum = designs.get(designKey(line.product_name ?? '') ?? '')
    if (!sum) continue
    const qty = num(line.qty)
    sum.sold += qty
    if (line.line_cost === null || line.line_total === null) continue
    sum.costed += qty
    sum.profit += num(line.line_total) - num(line.line_cost)
  }

  const designOf = new Map(input.adDesigns.map((ad) => [ad.ad_id, designKey(ad.product_name ?? '')]))
  let spend = 0
  let conversations = 0
  for (const row of input.ads) {
    spend += num(row.spend)
    conversations += num(row.conversations)
    const sum = designs.get(designOf.get(row.ad_id) ?? '')
    if (!sum) continue
    sum.spend += num(row.spend)
    sum.conversations += num(row.conversations)
    const day = String(row.day).slice(0, 10)
    if (num(row.spend) > 0 && (!sum.lastBoosted || day > sum.lastBoosted)) sum.lastBoosted = day
  }
  const average = ratio(spend, conversations)
  const restedSince = daysBefore(input.today, REST_DAYS)

  const audience = audienceByDesign(input.audience.map((row) => ({ ...row, product_name: designKey(row.product_name ?? '') })))
  const ownTarget = new Map(audience.designs.map((design) => [design.product, targetOf(design)]))
  const allTarget = targetOf(audience.all)

  const ideas = [...designs].map(([key, sum]): BoostIdea => {
    const own = ownTarget.get(key)
    const profitEach = ratio(sum.profit, sum.costed)
    const costPerConversation = ratio(sum.spend, sum.conversations)
    const costly = average !== null && costPerConversation !== null && sum.conversations >= MIN_CONVERSATIONS && costPerConversation > average * COSTLY
    return {
      name: sum.name,
      profitEach,
      sold: sum.sold,
      stock: sum.stock,
      phones: [...sum.phones].filter(([, units]) => units > 0).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, PHONES_SHOWN).map(([phone]) => phone),
      costPerConversation,
      lastBoosted: sum.lastBoosted,
      target: own ? { ...own, from: 'design' } : allTarget && { ...allTarget, from: 'all' },
      whyNot:
        sum.sold < MIN_SOLD ? 'few_sales'
        : sum.stock < MIN_STOCK ? 'low_stock'
        : profitEach === null ? 'no_cost'
        : profitEach <= 0 ? 'no_profit'
        : sum.lastBoosted && sum.lastBoosted > restedSince ? 'boosted_lately'
        : costly ? 'costly'
        : null,
    }
  })
  return ideas.sort((a, b) => Number(a.whyNot !== null) - Number(b.whyNot !== null) || (b.profitEach ?? -Infinity) - (a.profitEach ?? -Infinity) || b.sold - a.sold || a.name.localeCompare(b.name))
}
