import { describe, expect, it } from 'vitest'
import type { AdResultRow } from './adInsights'
import { runningBoosts } from './runningBoosts'

const today = '2026-12-30'
const row = (ad_id: string, day: string, spend: number, conversations: number, meta_orders = 0) => ({ ad_id, ad_account_id: 'a', ad_name: ad_id, day, spend, conversations, meta_orders }) as AdResultRow
// A finished boost that sets the average at about $0.10.
const past = row('past', '2026-12-01', 100, 1000)
const signs = (rows: AdResultRow[], at = today) => Object.fromEntries(runningBoosts(rows, at).boosts.map((boost) => [boost.adId, boost.sign]))

describe('runningBoosts', () => {
  it('says stop when a boost costs clearly more than the average', () => {
    const rows = [past, row('dear', '2026-12-28', 2, 8), row('dear', '2026-12-29', 2, 8), row('dear', '2026-12-30', 1, 4), row('good', '2026-12-28', 1, 20), row('good', '2026-12-29', 2, 10), row('good', '2026-12-30', 1, 4)]
    // "good" got dearer than its own start, which doesn't count against it.
    expect(signs(rows)).toEqual({ dear: 'stop', good: 'keep' })
    expect(runningBoosts(rows, today).boosts[0]).toMatchObject({ adId: 'dear', firstDay: '2026-12-28', spend: 5, conversations: 20, costPerConversation: 0.25 })
  })

  it('stops a boost that brings nobody', () => {
    expect(signs([past, row('silent', '2026-12-28', 2, 0), row('silent', '2026-12-29', 2, 0), row('silent', '2026-12-30', 1, 0)])).toEqual({ silent: 'stop' })
  })

  it('gives each day with spend, oldest first, with the newest still counting', () => {
    const { boosts } = runningBoosts([past, row('now', '2026-12-30', 1, 5), row('now', '2026-12-29', 2, 20, 1), row('now', '2026-12-28', 0, 3)], today)
    expect(boosts[0]).toMatchObject({ orders: 1, days: [{ day: '2026-12-29', spend: 2, conversations: 20, orders: 1, counting: false }, { day: '2026-12-30', spend: 1, conversations: 5, orders: 0, counting: true }] })
  })

  it('waits for two counted days and enough spend, leaving out the newest day', () => {
    const rows = [past, row('new', '2026-12-29', 5, 1), row('new', '2026-12-30', 5, 1), row('tiny', '2026-12-28', 0.1, 0), row('tiny', '2026-12-29', 0.1, 0), row('tiny', '2026-12-30', 0.1, 0)]
    expect(signs(rows)).toEqual({ new: 'early', tiny: 'early' })
  })

  it('lists only boosts that spent on the last two days Meta has', () => {
    const rows = [past, row('ended', '2026-12-27', 2, 20), row('yesterday', '2026-12-28', 2, 20), row('now', '2026-12-29', 2, 20)]
    expect(Object.keys(signs(rows)).sort()).toEqual(['now', 'yesterday'])
    expect(signs(rows, '2027-01-02')).toEqual({})
    expect(runningBoosts([], today)).toEqual({ boosts: [], average: null })
  })
})
