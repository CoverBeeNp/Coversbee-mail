import { boostSummaries, ratio, type AdResultRow } from './adInsights'

// Which boosts are running now, and whether to stop them. Checked against the
// store's own 2026 boosts: one that is dear in its first days stays dear, while
// one that gets dearer than its own start tells nothing about the days to come.
// So a boost is held against the average, never against itself.

// Days with spend, before the newest day, that a boost needs before it's judged.
export const JUDGE_AFTER_DAYS = 2
export const TOO_DEAR = 1.25
export const AVERAGE_DAYS = 90
// And enough spend to have brought this many conversations at the average cost.
export const ENOUGH_FOR = 10
// Meta's figures can be a day behind, and older ones don't show what runs now.
const STALE_DAYS = 2

// Orders are Meta's own count, as everywhere on this page.
export type BoostDay = { day: string; spend: number; conversations: number; orders: number; counting: boolean }

export type RunningBoost = {
  adId: string
  name: string
  firstDay: string
  spend: number
  conversations: number
  costPerConversation: number | null
  orders: number
  // Oldest first, only days with spend. The newest one is still being counted.
  days: BoostDay[]
  sign: 'stop' | 'keep' | 'early'
}

const num = (value: unknown) => Number(value ?? 0) || 0

function daysBefore(day: string, count: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) - count * 86_400_000).toISOString().slice(0, 10)
}

export function runningBoosts(ads: AdResultRow[], today: string): { boosts: RunningBoost[]; average: number | null } {
  const rows = ads.filter((row) => num(row.spend) > 0).map((row) => ({ ...row, day: String(row.day).slice(0, 10) }))
  const newest = rows.reduce((max, row) => (row.day > max ? row.day : max), '')
  if (!newest || newest < daysBefore(today, STALE_DAYS)) return { boosts: [], average: null }

  const recent = rows.filter((row) => row.day > daysBefore(newest, AVERAGE_DAYS))
  const average = ratio(recent.reduce((sum, row) => sum + num(row.spend), 0), recent.reduce((sum, row) => sum + num(row.conversations), 0))
  const running = new Set(rows.filter((row) => row.day >= daysBefore(newest, 1)).map((row) => row.ad_id))

  const boosts = boostSummaries(rows.filter((row) => running.has(row.ad_id))).map((boost): RunningBoost => {
    // The newest day is still being counted, so it isn't judged.
    const counted = rows.filter((row) => row.ad_id === boost.adId && row.day < newest)
    const spend = counted.reduce((sum, row) => sum + num(row.spend), 0)
    const conversations = counted.reduce((sum, row) => sum + num(row.conversations), 0)
    const early = average === null || counted.length < JUDGE_AFTER_DAYS || spend < average * ENOUGH_FOR
    return {
      adId: boost.adId,
      name: boost.name,
      firstDay: boost.firstDay,
      spend: boost.spend,
      conversations: boost.conversations,
      costPerConversation: boost.costPerConversation,
      orders: boost.metaOrders,
      days: rows
        .filter((row) => row.ad_id === boost.adId)
        .map((row) => ({ day: row.day, spend: num(row.spend), conversations: num(row.conversations), orders: num(row.meta_orders), counting: row.day === newest }))
        .sort((a, b) => a.day.localeCompare(b.day)),
      sign: early ? 'early' : spend >= conversations * average * TOO_DEAR ? 'stop' : 'keep',
    }
  })
  const rank = { stop: 0, keep: 1, early: 2 }
  return { boosts: boosts.sort((a, b) => rank[a.sign] - rank[b.sign] || b.spend - a.spend), average }
}
