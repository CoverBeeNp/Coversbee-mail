/* eslint-disable @typescript-eslint/no-explicit-any -- mocks for tests */
import { describe, it, expect, vi, beforeEach } from 'vitest'

const accountMock = vi.fn()
const insightsMock = vi.fn()
const audienceMock = vi.fn()
const adsMock = vi.fn()
const productsMock = vi.fn()

vi.mock('./client', async (importOriginal) => {
  const actual: any = await importOriginal()
  return {
    ...actual,
    getAdAccount: (...args: any[]) => accountMock(...args),
    getDailyAdInsights: (...args: any[]) => insightsMock(...args),
    getDailyAudienceInsights: (...args: any[]) => audienceMock(...args),
    getAds: (...args: any[]) => adsMock(...args),
  }
})

vi.mock('./adProducts', () => ({ refreshAdProducts: (...args: any[]) => productsMock(...args) }))

import { addDays, earliestMetaDay, monthRanges, parseAdAccountIds, syncMetaAds, todayIn } from './syncAds'
import { MetaApiError } from './client'

// Sync state per ad account, as meta_ad_accounts holds it.
let states: Record<string, any>
const upserts: any[][] = []
const upsertTables: string[] = []
const stateUpdates: any[] = []

const supabase: any = {
  from: (table: string) => ({
    select: () => ({ eq: (_c: string, id: string) => ({ maybeSingle: async () => ({ data: states[id] ?? null, error: null }) }) }),
    upsert: async (rows: any) => {
      if (table === 'meta_ad_accounts') stateUpdates.push(rows)
      else {
        upserts.push(rows)
        upsertTables.push(table)
      }
      return { error: null }
    },
  }),
}

// 2026-12-11 18:00 UTC is 23:45 on 2026-12-11 in Kathmandu.
const now = new Date('2026-12-11T18:00:00.000Z')
const base = { token: 't', adAccountIds: ['123'], now }

beforeEach(() => {
  vi.clearAllMocks()
  upserts.length = 0
  upsertTables.length = 0
  stateUpdates.length = 0
  states = {}
  accountMock.mockResolvedValue({ currency: 'USD', timezoneName: 'Asia/Kathmandu' })
  insightsMock.mockImplementation(async (_t: string, _a: string, since: string) => [{ ad_id: 'ad1', date_start: since, spend: '1.5' }])
  audienceMock.mockImplementation(async (_t: string, _a: string, since: string) => [
    { ad_id: 'ad1', date_start: since, age: '18-24', gender: 'female', spend: '1' },
    { ad_id: 'ad1', date_start: since, age: '18-24', gender: 'male', spend: '0.5' },
  ])
  adsMock.mockResolvedValue([{ id: 'ad1', name: 'Instagram post: Meet...', creative: { body: 'Meet the Shield Case' } }])
  productsMock.mockResolvedValue({ ads: 1, matched: 1 })
})

describe('date helpers', () => {
  it('splits a range into calendar months', () => {
    expect(monthRanges('2026-01-15', '2026-03-02')).toEqual([
      { since: '2026-01-15', until: '2026-01-31' },
      { since: '2026-02-01', until: '2026-02-28' },
      { since: '2026-03-01', until: '2026-03-02' },
    ])
  })

  it("uses the ad account's date", () => {
    expect(todayIn('Asia/Kathmandu', new Date('2026-12-11T18:30:00Z'))).toBe('2026-12-12')
    expect(todayIn(null, new Date('2026-12-11T18:30:00Z'))).toBe('2026-12-11')
  })

  it('reads one or several ad account ids', () => {
    expect(parseAdAccountIds('act_123, 456,,123')).toEqual(['123', '456'])
    expect(parseAdAccountIds(undefined)).toEqual([])
  })

  it("knows Meta's 37-month limit and adds days across months", () => {
    expect(earliestMetaDay('2026-12-11')).toBe('2023-11-12')
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01')
  })
})

describe('syncMetaAds', () => {
  it('does nothing until Meta is set up', async () => {
    const result = await syncMetaAds(supabase, { ...base, token: undefined })
    expect(result.status).toBe('not_configured')
    expect(accountMock).not.toHaveBeenCalled()
  })

  it('skips figures read in the last 6 hours unless forced', async () => {
    states['123'] = { settled_through: '2026-11-13', last_synced_at: '2026-12-11T15:00:00.000Z' }
    expect((await syncMetaAds(supabase, base)).status).toBe('skipped')
    expect((await syncMetaAds(supabase, { ...base, force: true })).status).toBe('synced')
  })

  it('reads the whole history from 2025 on the first run, month by month', async () => {
    const result = await syncMetaAds(supabase, base)
    expect(insightsMock.mock.calls[0].slice(2)).toEqual(['2025-01-01', '2025-01-31'])
    expect(insightsMock.mock.calls.at(-1)!.slice(2)).toEqual(['2026-12-01', '2026-12-11'])
    expect(insightsMock).toHaveBeenCalledTimes(24)
    expect(result).toMatchObject({ status: 'synced', rows: 24, remainingMonths: 0, errors: [] })
    expect(result.accounts).toEqual([{ adAccountId: '123', currency: 'USD', timezoneName: 'Asia/Kathmandu' }])
    expect(upserts[0][0]).toMatchObject({ ad_account_id: '123', ad_id: 'ad1', day: '2025-01-01', payload: { spend: '1.5' } })
    // Settled only up to the day before the 28-day refresh window.
    expect(stateUpdates.at(-1)).toMatchObject({ ad_account_id: '123', settled_through: '2026-11-13', currency: 'USD', timezone_name: 'Asia/Kathmandu', last_synced_at: now.toISOString() })
  })

  it('later runs read only the last 28 days again', async () => {
    states['123'] = { settled_through: '2026-11-13', last_synced_at: '2026-12-10T00:00:00.000Z' }
    await syncMetaAds(supabase, base)
    expect(insightsMock.mock.calls.map((c) => c.slice(2))).toEqual([
      ['2026-11-14', '2026-11-30'],
      ['2026-12-01', '2026-12-11'],
    ])
  })

  it('keeps each ad account on its own progress', async () => {
    states['123'] = { settled_through: '2026-11-13', last_synced_at: '2026-12-10T00:00:00.000Z' }
    const result = await syncMetaAds(supabase, { ...base, adAccountIds: ['123', '456'] })
    const calls = insightsMock.mock.calls.map((c) => [c[1], c[2]])
    expect(calls.filter((c) => c[0] === '123')).toHaveLength(2)
    expect(calls.filter((c) => c[0] === '456')[0]).toEqual(['456', '2025-01-01'])
    expect(stateUpdates.map((u) => u.ad_account_id)).toEqual(['123', '456'])
    expect(result.accounts.map((a) => a.adAccountId)).toEqual(['123', '456'])
  })

  it('skips only the accounts read recently', async () => {
    states['123'] = { settled_through: '2026-11-13', last_synced_at: '2026-12-11T15:00:00.000Z' }
    const result = await syncMetaAds(supabase, { ...base, adAccountIds: ['123', '456'] })
    expect(new Set(insightsMock.mock.calls.map((c) => c[1]))).toEqual(new Set(['456']))
    expect(result.status).toBe('synced')
  })

  it('reports an ad account it cannot reach and carries on with the next', async () => {
    accountMock.mockRejectedValueOnce(new MetaApiError('Meta API: Unsupported get request', 100))
    const result = await syncMetaAds(supabase, { ...base, adAccountIds: ['999', '123'] })
    expect(result.errors).toEqual(['Ad account 999: Meta API: Unsupported get request'])
    expect(insightsMock.mock.calls.every((c) => c[1] === '123')).toBe(true)
  })

  it('stops at the deadline and keeps what was settled', async () => {
    states['123'] = { settled_through: '2025-06-30', last_synced_at: null }
    const result = await syncMetaAds(supabase, { ...base, deadline: Date.now() - 1 })
    expect(insightsMock).not.toHaveBeenCalled()
    expect(audienceMock).not.toHaveBeenCalled()
    expect(adsMock).not.toHaveBeenCalled()
    expect(result.remainingMonths).toBe(18)
    expect(stateUpdates.at(-1)).toMatchObject({ settled_through: '2025-06-30' })
    expect(stateUpdates.at(-1)).not.toHaveProperty('last_synced_at')
  })

  it('stops when Meta throttles and says so plainly', async () => {
    insightsMock
      .mockResolvedValueOnce([{ ad_id: 'ad1', date_start: '2025-01-01' }])
      .mockRejectedValueOnce(new MetaApiError('Meta API: User request limit reached', 17))
    const result = await syncMetaAds(supabase, base)
    expect(insightsMock).toHaveBeenCalledTimes(2)
    expect(result.errors).toEqual(['Ad account 123, 2025-02-01 to 2025-02-28: Meta is limiting requests for now. The rest is read on a later sync.'])
    expect(result.remainingMonths).toBe(23)
    expect(stateUpdates.at(-1)).toMatchObject({ settled_through: '2025-01-31' })
    expect(stateUpdates.at(-1)).not.toHaveProperty('last_synced_at')
    // Meta isn't asked for anything else on the same run.
    expect(audienceMock).not.toHaveBeenCalled()
    expect(adsMock).not.toHaveBeenCalled()
  })
})

describe('age and gender, captions and designs', () => {
  it('reads the age and gender split from the start, with its own progress', async () => {
    states['123'] = { settled_through: '2026-11-13', audience_settled_through: null, last_synced_at: '2026-12-10T00:00:00.000Z' }
    const result = await syncMetaAds(supabase, base)
    expect(insightsMock).toHaveBeenCalledTimes(2)
    expect(audienceMock).toHaveBeenCalledTimes(24)
    expect(audienceMock.mock.calls[0].slice(2)).toEqual(['2025-01-01', '2025-01-31'])
    const audienceRows = upserts[upsertTables.indexOf('raw_meta_ad_audience')]
    expect(audienceRows[0]).toMatchObject({ ad_id: 'ad1', day: '2025-01-01', age: '18-24', gender: 'female' })
    expect(result.audienceRows).toBe(48)
    expect(stateUpdates.at(-1)).toMatchObject({ settled_through: '2026-11-13', audience_settled_through: '2026-11-13', last_synced_at: now.toISOString() })
  })

  it('keeps age and gender off the main figures table', async () => {
    await syncMetaAds(supabase, base)
    const mainRows = upserts.filter((_, i) => upsertTables[i] === 'raw_meta_ad_insights').flat()
    expect(mainRows.every((row) => !('age' in row))).toBe(true)
  })

  it('saves each boost caption, then links boosts to designs', async () => {
    const result = await syncMetaAds(supabase, base)
    const adRows = upserts[upsertTables.indexOf('meta_ads')]
    expect(adRows).toEqual([
      expect.objectContaining({ ad_id: 'ad1', ad_account_id: '123', name: 'Instagram post: Meet...', caption: 'Meet the Shield Case' }),
    ])
    expect(productsMock).toHaveBeenCalledWith(supabase, now)
    expect(result).toMatchObject({ ads: 1, matchedAds: 1, errors: [] })
  })

  it('does not link designs when nothing was read', async () => {
    states['123'] = { settled_through: '2026-11-13', last_synced_at: '2026-12-11T15:00:00.000Z' }
    await syncMetaAds(supabase, base)
    expect(productsMock).not.toHaveBeenCalled()
  })

  it('reports a failed caption read and leaves the account to be read again', async () => {
    adsMock.mockRejectedValueOnce(new MetaApiError('Meta API: User request limit reached', 17))
    const result = await syncMetaAds(supabase, base)
    expect(result.errors).toEqual(['Ad account 123, captions: Meta is limiting requests for now. The rest is read on a later sync.'])
    expect(stateUpdates.at(-1)).not.toHaveProperty('last_synced_at')
  })
})
