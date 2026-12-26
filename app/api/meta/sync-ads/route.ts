import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { requireStaff } from '@/lib/auth/requireStaff'
import { parseAdAccountIds, syncMetaAds } from '@/lib/meta/syncAds'
import { expireAfterMetaSync } from '@/lib/reports/afterSync'
import { expireReports } from '@/lib/reports/cacheTags'

export const maxDuration = 60

// Stops before the function limit. Anything unfinished is picked up next time.
const TIME_BUDGET_MS = 45_000

// Reads Meta ad figures when they are over 6 hours old, or now with ?force=1.
// Does nothing until META_ADS_TOKEN and META_AD_ACCOUNT_ID are set.
export async function POST(request: NextRequest) {
  const user = await requireStaff(request)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const result = await syncMetaAds(createServiceClient(), {
      token: process.env.META_ADS_TOKEN,
      adAccountIds: parseAdAccountIds(process.env.META_AD_ACCOUNT_ID),
      now: new Date(),
      deadline: Date.now() + TIME_BUDGET_MS,
      force: request.nextUrl.searchParams.get('force') === '1',
    })
    expireAfterMetaSync(result)
    return NextResponse.json({ ok: true, ...result })
  } catch (err) {
    // It may have stopped after saving some figures.
    expireReports('ads')
    return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 502 })
  }
}
