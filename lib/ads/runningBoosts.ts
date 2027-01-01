import type { ActiveAd } from '@/lib/meta/client'
import { nepalDay } from '@/lib/nepalTime'
import { boostName, boostSummaries, ratio, type AdResultRow } from './adInsights'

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
// Meta's figures can be a day behind. Older ones are too old to judge by.
const STALE_DAYS = 2

// Orders are Meta's own count, as everywhere on this page.
export type BoostDay = { day: string; spend: number; conversations: number; orders: number; counting: boolean }

export type RunningBoost = {
  adId: string
  name: string
  // Null when Meta gives no start and there are no figures yet.
  firstDay: string | null
  // The Nepal day it stops, null when it has no end.
  lastDay: string | null
  spend: number
  conversations: number
  costPerConversation: number | null
  orders: number
  // Oldest first, only days with spend. The newest one is still being counted.
  // Empty for a boost that just started.
  days: BoostDay[]
  sign: 'stop' | 'keep' | 'early' | 'new'
}

const num = (value: unknown) => Number(value ?? 0) || 0

function daysBefore(day: string, count: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) - count * 86_400_000).toISOString().slice(0, 10)
}

// Meta keeps calling an ad active after its end time, and before its start.
export function isRunning(ad: ActiveAd, now: Date): boolean {
  const at = now.getTime()
  return (ad.startsAt === null || Date.parse(ad.startsAt) <= at) && (ad.endsAt === null || Date.parse(ad.endsAt) > at)
}

// `running` is Meta's own list (loadRunningAds). Spend can't tell: a boost that
// ended yesterday has figures, and one that started an hour ago has none.
export function runningBoosts(ads: AdResultRow[], running: ActiveAd[], today: string): { boosts: RunningBoost[]; average: number | null } {
  const rows = ads.filter((row) => num(row.spend) > 0).map((row) => ({ ...row, day: String(row.day).slice(0, 10) }))
  const newest = rows.reduce((max, row) => (row.day > max ? row.day : max), '')
  const stale = !newest || newest < daysBefore(today, STALE_DAYS)

  const recent = newest ? rows.filter((row) => row.day > daysBefore(newest, AVERAGE_DAYS)) : []
  const average = ratio(recent.reduce((sum, row) => sum + num(row.spend), 0), recent.reduce((sum, row) => sum + num(row.conversations), 0))
  const ids = new Set(running.map((ad) => ad.id))
  const summaries = new Map(boostSummaries(rows.filter((row) => ids.has(row.ad_id))).map((boost) => [boost.adId, boost]))

  const boosts = running.map((ad): RunningBoost => {
    const lastDay = ad.endsAt && nepalDay(ad.endsAt)
    const boost = summaries.get(ad.id)
    if (!boost) {
      return { adId: ad.id, name: boostName(ad.name, ad.id), firstDay: ad.startsAt && nepalDay(ad.startsAt), lastDay, spend: 0, conversations: 0, costPerConversation: null, orders: 0, days: [], sign: 'new' }
    }
    // The newest day is still being counted, so it isn't judged.
    const counted = rows.filter((row) => row.ad_id === ad.id && row.day < newest)
    const spend = counted.reduce((sum, row) => sum + num(row.spend), 0)
    const conversations = counted.reduce((sum, row) => sum + num(row.conversations), 0)
    const early = stale || average === null || counted.length < JUDGE_AFTER_DAYS || spend < average * ENOUGH_FOR
    return {
      adId: ad.id,
      name: boost.name,
      firstDay: boost.firstDay,
      lastDay,
      spend: boost.spend,
      conversations: boost.conversations,
      costPerConversation: boost.costPerConversation,
      orders: boost.metaOrders,
      days: rows
        .filter((row) => row.ad_id === ad.id)
        .map((row) => ({ day: row.day, spend: num(row.spend), conversations: num(row.conversations), orders: num(row.meta_orders), counting: row.day === newest }))
        .sort((a, b) => a.day.localeCompare(b.day)),
      sign: early ? 'early' : spend >= conversations * average * TOO_DEAR ? 'stop' : 'keep',
    }
  })
  const rank = { stop: 0, keep: 1, early: 2, new: 3 }
  return { boosts: boosts.sort((a, b) => rank[a.sign] - rank[b.sign] || b.spend - a.spend), average }
}
