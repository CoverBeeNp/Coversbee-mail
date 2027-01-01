import type { Metadata } from 'next'
import { requireUser } from '@/lib/auth/requireUser'
import { boostIdeas } from '@/lib/ads/boostNext'
import { loadRunningAds } from '@/lib/ads/loadRunningAds'
import { runningBoosts } from '@/lib/ads/runningBoosts'
import { nepalToday } from '@/lib/nepalTime'
import { getAdDesigns, getAdResults, getAudience, getDailyMetrics, getLineFacts, getRestockRows } from '@/lib/reports/cachedReports'
import { AdsReport } from './AdsReport'

export const metadata: Metadata = { title: 'Ads & sales' }

export const dynamic = 'force-dynamic'

export default async function AdsPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  await requireUser()
  const { from, to } = await searchParams
  const now = new Date()

  // Gender, age and designs come from migration 0022 and the next Meta sync.
  // Without them the rest of the page still shows. Started now so it loads
  // alongside the main figures.
  const audienceLoad = Promise.all([getAudience(), getAdDesigns()])
    .then(([audienceRows, adDesigns]) => ({ audienceRows, adDesigns }))
    .catch(() => null)

  // Units sold per design, to show beside what was spent on it, and stock for
  // what to boost next.
  const linesLoad = getLineFacts().catch(() => null)
  const stockLoad = getRestockRows().catch(() => null)

  const runningLoad = loadRunningAds(now).catch((error) => {
    console.error('Could not read running boosts from Meta:', (error as Error).message)
    return 'unreachable' as const
  })

  let loaded
  try {
    loaded = await Promise.all([getDailyMetrics(), getAdResults()])
  } catch (error) {
    return (
      <div className="page space-y-6">
        <h1 className="text-2xl font-bold text-ink">Ads &amp; sales</h1>
        <div className="card space-y-2 text-sm">
          <p className="text-negative">Couldn&apos;t load the ad figures: {(error as Error).message}</p>
          <p className="text-muted">If this mentions stg_ad_results or website_orders, run migration 0021 in the Supabase SQL editor.</p>
        </div>
      </div>
    )
  }
  const [metricRows, adRows] = loaded

  const [audience, lines, stock, runningAds] = await Promise.all([audienceLoad, linesLoad, stockLoad, runningLoad])
  const today = nepalToday(now)
  const running = runningAds && runningAds !== 'unreachable' ? { ...runningBoosts(adRows, runningAds.ads, today), checkedAt: runningAds.checkedAt, today } : runningAds
  const ideas = audience && lines && stock ? boostIdeas({ lines, stock, ads: adRows, adDesigns: audience.adDesigns, audience: audience.audienceRows, today }) : null
  return <AdsReport metricRows={metricRows} adRows={adRows} audience={audience} lines={lines} ideas={ideas} running={running} from={from} to={to} />
}
