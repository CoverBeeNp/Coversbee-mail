import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/cache', () => ({ unstable_cache: (fn: unknown) => fn }))
vi.mock('@/lib/meta/client', async (original) => ({ ...(await original<object>()), getActiveAds: vi.fn() }))

import { getActiveAds } from '@/lib/meta/client'
import { loadRunningAds } from './loadRunningAds'

const now = new Date('2027-01-01T06:00:00Z')
const ad = (id: string, endsAt: string | null) => ({ id, name: id, startsAt: null, endsAt })

beforeEach(() => {
  vi.mocked(getActiveAds).mockReset()
  vi.stubEnv('META_ADS_TOKEN', 't')
  vi.stubEnv('META_AD_ACCOUNT_ID', '1,2')
})
afterEach(() => vi.unstubAllEnvs())

describe('loadRunningAds', () => {
  it('joins every account and drops ads past their end', async () => {
    vi.mocked(getActiveAds).mockResolvedValueOnce([ad('old', '2026-01-20T00:00:00.000Z')]).mockResolvedValueOnce([ad('now', '2027-01-05T00:00:00.000Z')])
    expect((await loadRunningAds(now))?.ads.map((a) => a.id)).toEqual(['now'])
  })

  it('throws when one account fails', async () => {
    vi.mocked(getActiveAds).mockResolvedValueOnce([]).mockRejectedValueOnce(new Error('down'))
    await expect(loadRunningAds(now)).rejects.toThrow('down')
  })

  it('is null when Meta is not set up', async () => {
    vi.stubEnv('META_ADS_TOKEN', '')
    expect(await loadRunningAds(now)).toBeNull()
    expect(getActiveAds).not.toHaveBeenCalled()
  })
})
