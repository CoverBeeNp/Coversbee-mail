import type { Metadata } from 'next'
import { createServiceClient } from '@/lib/supabase/server'
import { requireUser } from '@/lib/auth/requireUser'
import { loadDailyMetrics } from '@/lib/metrics/dailyMetrics'
import { loadAdDesigns, loadAdResults, loadAudience } from '@/lib/ads/loadAds'
import { AdsReport } from './AdsReport'

export const metadata: Metadata = { title: 'Ads & sales' }

export const dynamic = 'force-dynamic'

export default async function AdsPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  await requireUser()
  const { from, to } = await searchParams
  const supabase = createServiceClient()

  let loaded
  try {
    loaded = await Promise.all([loadDailyMetrics(supabase), loadAdResults(supabase)])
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

  // Gender, age and designs come from migration 0022 and the next Meta sync.
  // Without them the rest of the page still shows.
  let audience = null
  try {
    const [audienceRows, adDesigns] = await Promise.all([loadAudience(supabase), loadAdDesigns(supabase)])
    audience = { audienceRows, adDesigns }
  } catch {
    audience = null
  }
  return <AdsReport metricRows={metricRows} adRows={adRows} audience={audience} from={from} to={to} />
}
