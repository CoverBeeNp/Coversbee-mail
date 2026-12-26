// Links each boost to the case design its Instagram caption names, so ad
// results can be read by design. Matching is by name only: the caption has
// to mention the design ("Meet the Shield Case", "#desertcase"). Captions
// that name no design (sales, giveaways, general posts) stay unmatched.

// A design must have sold at least this many units to be matched, so
// one-off lines ("extra", "Delivery plus") and rarely sold names that are
// also common words ("Military", "Mirror") don't catch captions.
export const MIN_UNITS = 3

// Names used in captions that differ from the product name in Blanxer, keyed
// by the design's key (see designKey). Seen in captions on 2026-12-12: the Ice
// Case is also called the Icy Case and the Rhode case (it holds Rhode lip gloss).
const ALIASES: Record<string, string[]> = {
  ice: ['icy', 'rhode'],
}

export type Design = { key: string; name: string; phrases: { text: string; alias: boolean }[] }
export type ProductMatch = { productName: string | null; matchedBy: 'caption' | 'alias' | 'none' }

// Lower case, "silicone" read as "silicon", and anything that isn't a letter
// or digit (emoji, #, punctuation, line breaks) as one space.
export function normalize(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/silicone/g, 'silicon')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

// The design a product name belongs to, without a trailing "case", so
// "Desert" and "Desert Case" are one design. Null for a name that is only
// "case" or only digits.
export function designKey(productName: string): string | null {
  const key = normalize(productName).replace(/(^| )cases?$/, '').trim()
  return key && !/^[0-9 ]+$/.test(key) ? key : null
}

// A display name that looks typed with care: "Silicon" over "SIlicon".
function looksTidy(name: string): boolean {
  return !/^[A-Z]{2}[a-z]/.test(name)
}

// The designs to match against, from product names and units sold. Each
// design's name is its best-selling tidy spelling.
export function buildDesigns(sales: { product_name: string | null; qty: number | null }[]): Design[] {
  const byKey = new Map<string, { units: number; spellings: Map<string, number> }>()
  for (const line of sales) {
    if (!line.product_name) continue
    const key = designKey(line.product_name)
    if (!key) continue
    const entry = byKey.get(key) ?? { units: 0, spellings: new Map() }
    const units = Number(line.qty ?? 0)
    const spelling = line.product_name.trim()
    entry.units += units
    entry.spellings.set(spelling, (entry.spellings.get(spelling) ?? 0) + units)
    byKey.set(key, entry)
  }

  const designs: Design[] = []
  for (const [key, entry] of byKey) {
    if (entry.units < MIN_UNITS) continue
    const spellings = [...entry.spellings.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    const name = (spellings.find(([s]) => looksTidy(s)) ?? spellings[0])[0]
    const phrases = [{ text: key, alias: false }, ...(ALIASES[key] ?? []).map((text) => ({ text, alias: true }))]
    designs.push({ key, name, phrases })
  }
  return designs.sort((a, b) => a.key.localeCompare(b.key))
}

type Hit = { start: number; end: number; design: Design; alias: boolean }

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

// Where a phrase appears in the normalized caption: as words ("sucker pro",
// "desert cases"), or run together as in a hashtag ("suckerpro", "desertcase").
function findPhrase(caption: string, phrase: string): { start: number; end: number }[] {
  const words = phrase.split(' ').map(escapeRegExp)
  const pattern = new RegExp(`(?<![a-z0-9])(?:${words.join(' ')}|${words.join('')})(?: ?cases?)?(?![a-z0-9])`, 'g')
  return [...caption.matchAll(pattern)].map((m) => ({ start: m.index, end: m.index + m[0].length }))
}

// The design a caption is about: the one it names most often, counting
// hashtags, and the first named on a tie. A name inside a longer one ("Butterfly"
// in "Half Butterfly") doesn't count separately.
export function matchCaption(caption: string | null | undefined, designs: Design[]): ProductMatch {
  const text = normalize(caption ?? '')
  if (!text) return { productName: null, matchedBy: 'none' }

  const hits: Hit[] = []
  for (const design of designs) {
    for (const phrase of design.phrases) {
      for (const span of findPhrase(text, phrase.text)) hits.push({ ...span, design, alias: phrase.alias })
    }
  }
  const length = (hit: Hit) => hit.end - hit.start
  const kept = hits.filter(
    (hit) => !hits.some((other) => other !== hit && other.start <= hit.start && other.end >= hit.end && length(other) > length(hit))
  )
  if (kept.length === 0) return { productName: null, matchedBy: 'none' }

  const byDesign = new Map<string, { count: number; first: number; alias: boolean; design: Design }>()
  for (const hit of kept) {
    const entry = byDesign.get(hit.design.key)
    if (!entry) byDesign.set(hit.design.key, { count: 1, first: hit.start, alias: hit.alias, design: hit.design })
    else {
      entry.count++
      if (hit.start < entry.first) entry.first = hit.start
      entry.alias = entry.alias && hit.alias
    }
  }
  const best = [...byDesign.values()].sort((a, b) => b.count - a.count || a.first - b.first)[0]
  return { productName: best.design.name, matchedBy: best.alias ? 'alias' : 'caption' }
}

// Instagram boosts are named "Instagram post: <start of the caption>...".
// The ad name stands in when Meta gives no caption.
export function captionOf(ad: { caption?: string | null; name?: string | null }): string {
  if (ad.caption && ad.caption.trim()) return ad.caption
  return (ad.name ?? '').replace(/^Instagram post:\s*/i, '').replace(/\.\.\.$/, '')
}
