import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { adAccountPath, getAdAccount, getDailyAdInsights, MetaApiError } from './client'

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
