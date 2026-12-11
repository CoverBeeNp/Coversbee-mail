/* eslint-disable @typescript-eslint/no-explicit-any -- mocks for tests */
import { describe, it, expect, vi, beforeEach } from 'vitest'

const accountMock = vi.fn()
const insightsMock = vi.fn()

vi.mock('./client', async (importOriginal) => {
  const actual: any = await importOriginal()
  return {
    ...actual,
    getAdAccount: (...args: any[]) => accountMock(...args),
    getDailyAdInsights: (...args: any[]) => insightsMock(...args),
  }
})

import { addDays, earliestMetaDay, monthRanges, syncMetaAds, todayIn } from './syncAds'
import { MetaApiError } from './client'

let state: any
const upserts: any[][] = []
const stateUpdates: any[] = []

const supabase: any = {
  from: (table: string) => ({
    select: () => ({ eq: () => ({ single: async () => ({ data: state, error: null }) }) }),
    upsert: async (rows: any[]) => {
      upserts.push(rows)
      return { error: null }
    },
    update: (values: any) => ({
      eq: async () => {
        if (table === 'meta_ads_sync_state') stateUpdates.push(values)
        return { error: null }
      },
    }),
  }),
}

// 2026-12-11 18:00 UTC is 23:45 on 2026-12-11 in Kathmandu.
const now = new Date('2026-12-11T18:00:00.000Z')
const base = { token: 't', adAccountId: '123', now }

beforeEach(() => {
  vi.clearAllMocks()
  upserts.length = 0
  stateUpdates.length = 0
  state = { ad_account_id: null, settled_through: null, last_synced_at: null }
  accountMock.mockResolvedValue({ currency: 'USD', timezoneName: 'Asia/Kathmandu' })
  insightsMock.mockImplementation(async (_t: string, _a: string, since: string) => [{ ad_id: 'ad1', date_start: since, spend: '1.5' }])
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
    state.last_synced_at = '2026-12-11T15:00:00.000Z'
    expect((await syncMetaAds(supabase, base)).status).toBe('skipped')
    expect((await syncMetaAds(supabase, { ...base, force: true })).status).toBe('synced')
  })

  it('reads the whole history from 2025 on the first run, month by month', async () => {
    const result = await syncMetaAds(supabase, base)
    expect(insightsMock.mock.calls[0].slice(2)).toEqual(['2025-01-01', '2025-01-31'])
    expect(insightsMock.mock.calls.at(-1)!.slice(2)).toEqual(['2026-12-01', '2026-12-11'])
    expect(insightsMock).toHaveBeenCalledTimes(24)
    expect(result).toMatchObject({ status: 'synced', rows: 24, remainingMonths: 0, errors: [], currency: 'USD' })
    expect(upserts[0][0]).toMatchObject({ ad_account_id: '123', ad_id: 'ad1', day: '2025-01-01', payload: { spend: '1.5' } })
    // Settled only up to the day before the 28-day refresh window.
    expect(stateUpdates.at(-1)).toMatchObject({ settled_through: '2026-11-13', currency: 'USD', timezone_name: 'Asia/Kathmandu', last_synced_at: now.toISOString() })
  })

  it('later runs read only the last 28 days again', async () => {
    state = { ad_account_id: '123', settled_through: '2026-11-13', last_synced_at: '2026-12-10T00:00:00.000Z' }
    await syncMetaAds(supabase, base)
    expect(insightsMock.mock.calls.map((c) => c.slice(2))).toEqual([
      ['2026-11-14', '2026-11-30'],
      ['2026-12-01', '2026-12-11'],
    ])
  })

  it('starts again for a different ad account', async () => {
    state = { ad_account_id: '999', settled_through: '2026-11-13', last_synced_at: null }
    await syncMetaAds(supabase, base)
    expect(insightsMock.mock.calls[0].slice(2)).toEqual(['2025-01-01', '2025-01-31'])
  })

  it('stops at the deadline and keeps what was settled', async () => {
    state = { ad_account_id: '123', settled_through: '2025-06-30', last_synced_at: null }
    const result = await syncMetaAds(supabase, { ...base, deadline: Date.now() - 1 })
    expect(insightsMock).not.toHaveBeenCalled()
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
    expect(result.errors).toEqual(['2025-02-01 to 2025-02-28: Meta is limiting requests for now. The rest is read on a later sync.'])
    expect(result.remainingMonths).toBe(23)
    expect(stateUpdates.at(-1)).toMatchObject({ settled_through: '2025-01-31' })
    expect(stateUpdates.at(-1)).not.toHaveProperty('last_synced_at')
  })
})
