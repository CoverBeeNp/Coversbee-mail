import { describe, expect, it } from 'vitest'
import type { AdResultRow } from './adInsights'
import type { ActiveAd } from '@/lib/meta/client'
import { isRunning, runningBoosts } from './runningBoosts'

const today = '2026-12-30'
const row = (ad_id: string, day: string, spend: number, conversations: number, meta_orders = 0) => ({ ad_id, ad_account_id: 'a', ad_name: ad_id, day, spend, conversations, meta_orders }) as AdResultRow
// A finished boost that sets the average at about $0.10.
const past = row('past', '2026-12-01', 100, 1000)
const ad = (id: string, more: Partial<ActiveAd> = {}): ActiveAd => ({ id, name: id, startsAt: null, endsAt: null, ...more })
// Every ad in the rows but the finished one is running.
const on = (rows: AdResultRow[]) => [...new Set(rows.map((r) => r.ad_id))].filter((id) => id !== 'past').map((id) => ad(id!))
const signs = (rows: AdResultRow[], at = today) => Object.fromEntries(runningBoosts(rows, on(rows), at).boosts.map((boost) => [boost.adId, boost.sign]))

describe('runningBoosts', () => {
  it('says stop when a boost costs clearly more than the average', () => {
    const rows = [past, row('dear', '2026-12-28', 2, 8), row('dear', '2026-12-29', 2, 8), row('dear', '2026-12-30', 1, 4), row('good', '2026-12-28', 1, 20), row('good', '2026-12-29', 2, 10), row('good', '2026-12-30', 1, 4)]
    // "good" got dearer than its own start, which doesn't count against it.
    expect(signs(rows)).toEqual({ dear: 'stop', good: 'keep' })
    expect(runningBoosts(rows, on(rows), today).boosts[0]).toMatchObject({ adId: 'dear', firstDay: '2026-12-28', spend: 5, conversations: 20, costPerConversation: 0.25 })
  })

  it('stops a boost that brings nobody', () => {
    expect(signs([past, row('silent', '2026-12-28', 2, 0), row('silent', '2026-12-29', 2, 0), row('silent', '2026-12-30', 1, 0)])).toEqual({ silent: 'stop' })
  })

  it('gives each day with spend, oldest first, with the newest still counting', () => {
    const { boosts } = runningBoosts([past, row('now', '2026-12-30', 1, 5), row('now', '2026-12-29', 2, 20, 1), row('now', '2026-12-28', 0, 3)], [ad('now')], today)
    expect(boosts[0]).toMatchObject({ orders: 1, days: [{ day: '2026-12-29', spend: 2, conversations: 20, orders: 1, counting: false }, { day: '2026-12-30', spend: 1, conversations: 5, orders: 0, counting: true }] })
  })

  it('waits for two counted days and enough spend, leaving out the newest day', () => {
    const rows = [past, row('new', '2026-12-29', 5, 1), row('new', '2026-12-30', 5, 1), row('tiny', '2026-12-28', 0.1, 0), row('tiny', '2026-12-29', 0.1, 0), row('tiny', '2026-12-30', 0.1, 0)]
    expect(signs(rows)).toEqual({ new: 'early', tiny: 'early' })
  })

  it("lists only the boosts on Meta's list, whatever spent lately", () => {
    const rows = [past, row('ended', '2026-12-30', 2, 20), row('now', '2026-12-29', 2, 20)]
    expect(runningBoosts(rows, [ad('now', { endsAt: '2027-01-02T20:00:00.000Z' })], today).boosts).toMatchObject([{ adId: 'now', spend: 2, lastDay: '2027-01-03' }])
    expect(runningBoosts(rows, [], today).boosts).toEqual([])
  })

  it('shows a boost that just started, without figures', () => {
    const { boosts } = runningBoosts([past], [ad('fresh', { name: 'Instagram post: Fresh', startsAt: '2026-12-30T02:00:00.000Z' })], today)
    expect(boosts).toMatchObject([{ adId: 'fresh', name: 'Fresh', firstDay: '2026-12-30', lastDay: null, days: [], sign: 'new' }])
    expect(runningBoosts([], [ad('fresh')], today)).toMatchObject({ boosts: [{ firstDay: null, sign: 'new' }], average: null })
  })

  it("doesn't judge by figures that are days old", () => {
    const rows = [past, row('dear', '2026-12-28', 2, 8), row('dear', '2026-12-29', 2, 8), row('dear', '2026-12-30', 1, 4)]
    expect(signs(rows)).toEqual({ dear: 'stop' })
    expect(signs(rows, '2027-01-02')).toEqual({ dear: 'early' })
  })
})

describe('isRunning', () => {
  const now = new Date('2027-01-01T06:00:00Z')
  it('needs the start to have come and the end not to have passed', () => {
    expect(isRunning(ad('a'), now)).toBe(true)
    expect(isRunning(ad('a', { startsAt: '2026-12-30T00:00:00.000Z', endsAt: '2027-01-02T00:00:00.000Z' }), now)).toBe(true)
    expect(isRunning(ad('a', { endsAt: '2026-01-20T00:00:00.000Z' }), now)).toBe(false)
    expect(isRunning(ad('a', { startsAt: '2027-01-02T00:00:00.000Z' }), now)).toBe(false)
  })
})
