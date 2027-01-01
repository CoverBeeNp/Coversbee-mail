import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { adAccountPath, getActiveAds, getAdAccount, getAds, getDailyAdInsights, getDailyAudienceInsights, MetaApiError } from './client'

const fetchMock = vi.fn()

function reply(body: unknown, status = 200) {
  return { ok: status < 400, status, json: async () => body }
}

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => vi.unstubAllGlobals())

describe('adAccountPath', () => {
  it('adds the act_ prefix once', () => {
    expect(adAccountPath('123')).toBe('act_123')
    expect(adAccountPath('act_123')).toBe('act_123')
  })
})

describe('getAdAccount', () => {
  it('reads currency and time zone, sending the token in a header', async () => {
    fetchMock.mockResolvedValue(reply({ currency: 'USD', timezone_name: 'Asia/Kathmandu', id: 'act_1' }))
    expect(await getAdAccount('secret', '1')).toEqual({ currency: 'USD', timezoneName: 'Asia/Kathmandu' })
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toContain('/act_1?fields=currency,timezone_name')
    expect(url).not.toContain('secret')
    expect(init.headers.Authorization).toBe('Bearer secret')
  })
})

describe('getDailyAdInsights', () => {
  it('asks for daily rows per ad in the range and follows every page', async () => {
    fetchMock
      .mockResolvedValueOnce(reply({ data: [{ ad_id: 'a', date_start: '2026-01-01' }], paging: { next: 'https://graph.facebook.com/next-page' } }))
      .mockResolvedValueOnce(reply({ data: [{ ad_id: 'b', date_start: '2026-01-02' }], paging: {} }))
    const rows = await getDailyAdInsights('t', '1', '2026-01-01', '2026-01-31')
    expect(rows.map((r) => r.ad_id)).toEqual(['a', 'b'])
    const first = new URL(fetchMock.mock.calls[0][0])
    expect(first.pathname).toMatch(/\/act_1\/insights$/)
    expect(first.searchParams.get('level')).toBe('ad')
    expect(first.searchParams.get('time_increment')).toBe('1')
    expect(JSON.parse(first.searchParams.get('time_range')!)).toEqual({ since: '2026-01-01', until: '2026-01-31' })
    expect(first.searchParams.get('fields')).toContain('spend')
    expect(fetchMock.mock.calls[1][0]).toBe('https://graph.facebook.com/next-page')
  })

  it("throws Meta's error with its code", async () => {
    fetchMock.mockResolvedValue(reply({ error: { message: 'User request limit reached', code: 17 } }, 400))
    const err = await getDailyAdInsights('t', '1', '2026-01-01', '2026-01-31').catch((e) => e)
    expect(err).toBeInstanceOf(MetaApiError)
    expect(err.message).toBe('Meta API: User request limit reached')
    expect(err.isRateLimit).toBe(true)
  })
})

describe('getDailyAudienceInsights', () => {
  it('asks for the same daily rows split by age and gender', async () => {
    fetchMock.mockResolvedValueOnce(reply({ data: [{ ad_id: 'a', date_start: '2026-01-01', age: '18-24', gender: 'female' }] }))
    const rows = await getDailyAudienceInsights('t', '1', '2026-01-01', '2026-01-31')
    expect(rows).toHaveLength(1)
    const url = new URL(fetchMock.mock.calls[0][0])
    expect(url.searchParams.get('breakdowns')).toBe('age,gender')
    expect(url.searchParams.get('fields')).toContain('actions')
    expect(url.searchParams.get('fields')).not.toContain('inline_link_clicks')
  })
})

describe('getAds', () => {
  it('reads current ads, then archived and deleted ones, once each', async () => {
    fetchMock
      .mockResolvedValueOnce(reply({ data: [{ id: '1', name: 'A', creative: { body: 'Meet the Shield Case' } }] }))
      .mockResolvedValueOnce(reply({ data: [{ id: '2', name: 'B' }, { id: '1', name: 'A' }] }))
    const ads = await getAds('t', '9')
    expect(ads.map((ad) => ad.id)).toEqual(['1', '2'])
    expect(ads[0].creative?.body).toBe('Meet the Shield Case')
    expect(new URL(fetchMock.mock.calls[0][0]).searchParams.get('filtering')).toBeNull()
    expect(JSON.parse(new URL(fetchMock.mock.calls[1][0]).searchParams.get('filtering')!)[0].value).toEqual(['ARCHIVED', 'DELETED'])
  })
})

describe('getActiveAds', () => {
  it('asks for active ads and takes whichever end comes first', async () => {
    fetchMock.mockResolvedValue(reply({ data: [
      { id: '1', name: 'Post', effective_status: 'ACTIVE', adset: { start_time: '2027-01-01T00:00:00-0600', end_time: '2027-01-07T20:16:14-0600' }, campaign: { stop_time: '2027-01-06T00:00:00+0000' } },
      { id: '2', effective_status: 'ACTIVE' },
      { id: '3', effective_status: 'PAUSED' },
    ] }))
    expect(await getActiveAds('secret', '1')).toEqual([
      { id: '1', name: 'Post', startsAt: '2027-01-01T06:00:00.000Z', endsAt: '2027-01-06T00:00:00.000Z' },
      { id: '2', name: null, startsAt: null, endsAt: null },
    ])
    const url = new URL(fetchMock.mock.calls[0][0])
    expect(url.pathname).toMatch(/\/act_1\/ads$/)
    expect(JSON.parse(url.searchParams.get('filtering')!)).toEqual([{ field: 'effective_status', operator: 'IN', value: ['ACTIVE'] }])
  })

  it('throws when Meta refuses, so nobody reads it as none running', async () => {
    fetchMock.mockResolvedValue(reply({ error: { message: 'Invalid token', code: 190 } }, 400))
    await expect(getActiveAds('t', '1')).rejects.toBeInstanceOf(MetaApiError)
  })
})
