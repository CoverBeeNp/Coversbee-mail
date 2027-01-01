import { unstable_cache } from 'next/cache'
import { getActiveAds, type ActiveAd } from '@/lib/meta/client'
import { parseAdAccountIds } from '@/lib/meta/syncAds'
import { isRunning } from './runningBoosts'

export const RUNNING_MAX_AGE_MINUTES = 10
const MAX_AGE_MS = RUNNING_MAX_AGE_MINUTES * 60 * 1000
const TIMEOUT_MS = 8_000

const read = unstable_cache(
  // The slot is part of the key, so an old answer is never shown while a new
  // one loads: a boost may have been stopped since.
  async (accounts: string, slot: number): Promise<{ checkedAt: string; ads: ActiveAd[] }> => {
    void slot
    const signal = AbortSignal.timeout(TIMEOUT_MS)
    const ads = await Promise.all(accounts.split(',').map((id) => getActiveAds(process.env.META_ADS_TOKEN!, id, signal)))
    return { checkedAt: new Date().toISOString(), ads: ads.flat() }
  },
  ['running-ads', 'v1'],
  { revalidate: RUNNING_MAX_AGE_MINUTES * 60 }
)

// The boosts running now, asked from Meta because saved figures only say what
// spent money lately. Null when Meta isn't set up, and throws when any account
// can't be read, so a part is never shown as the whole. Call only after
// requireUser().
export async function loadRunningAds(now: Date): Promise<{ checkedAt: string; ads: ActiveAd[] } | null> {
  const accounts = parseAdAccountIds(process.env.META_AD_ACCOUNT_ID)
  if (!process.env.META_ADS_TOKEN || accounts.length === 0) return null
  const { checkedAt, ads } = await read(accounts.join(','), Math.floor(now.getTime() / MAX_AGE_MS))
  return { checkedAt, ads: ads.filter((ad) => isRunning(ad, now)) }
}
