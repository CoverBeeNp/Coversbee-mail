// Who responds to boosts, by case design, gender and age band, from the
// ad_audience_by_product view (migration 0022). These are the people Meta
// showed the boosts to and who messaged, not buyers: Blanxer orders carry no
// gender. Meta also steers each boost towards whoever responds most cheaply,
// so cost per conversation is the fair comparison, not raw counts.

import { daysInRange, ratio } from './adInsights'

export type AudienceRow = {
  day: string
  product_name: string | null
  gender: string
  age: string
  spend: number | string | null
  impressions: number | string | null
  conversations: number | string | null
  deep_conversations: number | string | null
  meta_orders: number | string | null
}

export type Gender = 'female' | 'male'
export const GENDERS: Gender[] = ['female', 'male']
export const GENDER_LABEL: Record<Gender, string> = { female: 'Women', male: 'Men' }

// Meta's age bands, youngest first. Unknown goes last.
const AGE_ORDER = ['13-17', '18-24', '25-34', '35-44', '45-54', '55-64', '65+']

// A design needs this many conversations before the page suggests whom to target.
export const MIN_CONVERSATIONS = 30
// One gender's conversations must cost at least this much less to count as a lean.
export const CLEAR_DIFFERENCE = 0.2

type GenderFigures = {
  gender: Gender
  spend: number
  impressions: number
  conversations: number
  deepConversations: number
  costPerConversation: number | null
  shareOfConversations: number | null
  shareOfImpressions: number | null
}

export type AgeFigures = {
  age: string
  spend: number
  conversations: number
  costPerConversation: number | null
} & Record<Gender, number>

export type Lean =
  | { kind: 'gender'; gender: Gender; topAge: string | null; cheaperBy: number }
  | { kind: 'even' }
  | { kind: 'too_few'; needed: number }

export type DesignAudience = {
  product: string | null
  spend: number
  impressions: number
  conversations: number
  deepConversations: number
  metaOrders: number
  genders: GenderFigures[]
  ages: AgeFigures[]
  lean: Lean
}

function num(value: unknown): number {
  const n = Number(value ?? 0)
  return Number.isFinite(n) ? n : 0
}

function isGender(value: string): value is Gender {
  return value === 'female' || value === 'male'
}

function ageRank(age: string): number {
  const i = AGE_ORDER.indexOf(age)
  return i === -1 ? AGE_ORDER.length : i
}

function summarize(product: string | null, rows: AudienceRow[]): DesignAudience {
  const totals = { spend: 0, impressions: 0, conversations: 0, deepConversations: 0, metaOrders: 0 }
  const byGender = new Map<Gender, Omit<GenderFigures, 'costPerConversation' | 'shareOfConversations' | 'shareOfImpressions'>>()
  const byAge = new Map<string, AgeFigures>()

  for (const row of rows) {
    const spend = num(row.spend)
    const impressions = num(row.impressions)
    const conversations = num(row.conversations)
    const deep = num(row.deep_conversations)
    totals.spend += spend
    totals.impressions += impressions
    totals.conversations += conversations
    totals.deepConversations += deep
    totals.metaOrders += num(row.meta_orders)

    if (isGender(row.gender)) {
      const g = byGender.get(row.gender) ?? { gender: row.gender, spend: 0, impressions: 0, conversations: 0, deepConversations: 0 }
      g.spend += spend
      g.impressions += impressions
      g.conversations += conversations
      g.deepConversations += deep
      byGender.set(row.gender, g)
    }

    const age = row.age && row.age.toLowerCase() !== 'unknown' ? row.age : 'Unknown'
    const a = byAge.get(age) ?? { age, spend: 0, conversations: 0, costPerConversation: null, female: 0, male: 0 }
    a.spend += spend
    a.conversations += conversations
    if (isGender(row.gender)) a[row.gender] += conversations
    byAge.set(age, a)
  }

  const knownConversations = GENDERS.reduce((sum, g) => sum + (byGender.get(g)?.conversations ?? 0), 0)
  const knownImpressions = GENDERS.reduce((sum, g) => sum + (byGender.get(g)?.impressions ?? 0), 0)
  const genders = GENDERS.map((gender) => {
    const g = byGender.get(gender) ?? { gender, spend: 0, impressions: 0, conversations: 0, deepConversations: 0 }
    return {
      ...g,
      costPerConversation: ratio(g.spend, g.conversations),
      shareOfConversations: ratio(g.conversations, knownConversations),
      shareOfImpressions: ratio(g.impressions, knownImpressions),
    }
  })
  const ages = [...byAge.values()]
    .map((a) => ({ ...a, costPerConversation: ratio(a.spend, a.conversations) }))
    .sort((x, y) => ageRank(x.age) - ageRank(y.age))

  return { product, ...totals, genders, ages, lean: leanOf(totals.conversations, genders, ages) }
}

// Whom the figures point to: the gender whose conversations cost clearly
// less, and that gender's busiest age band. Only with enough conversations.
function leanOf(conversations: number, genders: GenderFigures[], ages: AgeFigures[]): Lean {
  if (conversations < MIN_CONVERSATIONS) return { kind: 'too_few', needed: MIN_CONVERSATIONS }
  const [a, b] = genders
  let cheaper: GenderFigures
  let cheaperBy: number
  if (a.costPerConversation === null && b.costPerConversation === null) return { kind: 'even' }
  if (a.costPerConversation === null || b.costPerConversation === null) {
    // One gender brought no conversations at all.
    cheaper = a.costPerConversation === null ? b : a
    cheaperBy = 1
  } else {
    cheaper = a.costPerConversation <= b.costPerConversation ? a : b
    const dearer = cheaper === a ? b : a
    cheaperBy = dearer.costPerConversation! > 0 ? 1 - cheaper.costPerConversation! / dearer.costPerConversation! : 0
  }
  if (cheaperBy < CLEAR_DIFFERENCE) return { kind: 'even' }

  const top = ages
    .filter((age) => age.age !== 'Unknown' && age[cheaper.gender] > 0)
    .sort((x, y) => y[cheaper.gender] - x[cheaper.gender])[0]
  return { kind: 'gender', gender: cheaper.gender, topAge: top?.age ?? null, cheaperBy }
}

// The ages to boost to are the fewest neighbouring bands holding this share of
// the conversations.
export const AGE_SHARE = 0.75

// Null gender means both. Ages are null when no conversation has a known age.
export type Target = { gender: Gender | null; ages: string | null; cheaperBy: number | null }

// Whom to boost to, from who responded before. Null with too few conversations.
export function targetOf(design: DesignAudience): Target | null {
  const { lean } = design
  if (lean.kind === 'too_few') return null
  const gender = lean.kind === 'gender' ? lean.gender : null
  return { gender, ages: ageSpan(design.ages, gender), cheaperBy: lean.kind === 'gender' ? lean.cheaperBy : null }
}

function ageSpan(ages: AgeFigures[], gender: Gender | null): string | null {
  // Every adult band, so that bands on either side of an empty one aren't neighbours.
  const bands = AGE_ORDER.slice(1).map((age) => {
    const found = ages.find((a) => a.age === age)
    return { age, count: !found ? 0 : gender ? found[gender] : found.female + found.male }
  })
  const total = bands.reduce((sum, band) => sum + band.count, 0)
  if (total === 0) return null
  for (let size = 1; size <= bands.length; size++) {
    let best = { start: 0, count: -1 }
    for (let start = 0; start + size <= bands.length; start++) {
      const count = bands.slice(start, start + size).reduce((sum, band) => sum + band.count, 0)
      if (count > best.count) best = { start, count }
    }
    if (best.count < total * AGE_SHARE) continue
    const from = bands[best.start].age.match(/^\d+/)![0]
    const to = bands[best.start + size - 1].age
    return to === '65+' ? `${from}+` : `${from}–${to.split('-')[1]}`
  }
  return null
}

// One summary per design in the date range, most spend first, with boosts
// that name no design last. `all` adds every design up.
export function audienceByDesign(rows: AudienceRow[], from?: string, to?: string): { designs: DesignAudience[]; all: DesignAudience } {
  const inRange = daysInRange(
    rows.map((row) => ({ ...row, day: String(row.day).slice(0, 10) })),
    from,
    to
  )
  const groups = new Map<string | null, AudienceRow[]>()
  for (const row of inRange) {
    const key = row.product_name ?? null
    const list = groups.get(key) ?? []
    list.push(row)
    groups.set(key, list)
  }
  const designs = [...groups.entries()]
    .map(([product, list]) => summarize(product, list))
    .filter((design) => design.spend > 0 || design.conversations > 0)
    .sort((x, y) => (x.product === null ? 1 : 0) - (y.product === null ? 1 : 0) || y.spend - x.spend)
  return { designs, all: summarize(null, inRange) }
}
