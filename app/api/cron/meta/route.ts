import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { isCronRequest } from '@/lib/auth/cronSecret'
import { parseAdAccountIds, syncMetaAds } from '@/lib/meta/syncAds'
import { expireAfterMetaSync } from '@/lib/reports/afterSync'
import { expireReports } from '@/lib/reports/cacheTags'

export const maxDuration = 60

// Stops before the function limit. Anything unfinished is picked up next time.
const TIME_BUDGET_MS = 45_000

// The scheduled Meta sync (.github/workflows/sync.yml), the same work as the
// staff route app/api/meta/sync-ads. It reads Meta only when the figures are
// over 6 hours old, so calling it often costs nothing.
export async function POST(request: NextRequest) {
  if (!isCronRequest(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const result = await syncMetaAds(createServiceClient(), {
      token: process.env.META_ADS_TOKEN,
      adAccountIds: parseAdAccountIds(process.env.META_AD_ACCOUNT_ID),
      now: new Date(),
      deadline: Date.now() + TIME_BUDGET_MS,
    })
    expireAfterMetaSync(result)
    return NextResponse.json({ ok: true, ...result })
  } catch (err) {
    // It may have stopped after saving some figures.
    expireReports('ads')
    return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 502 })
  }
}
