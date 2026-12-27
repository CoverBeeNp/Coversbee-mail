import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { isCronRequest } from '@/lib/auth/cronSecret'
import { syncFromBlanxer } from '@/lib/blanxer/sync'
import { expireAfterBlanxerSync } from '@/lib/reports/afterSync'
import { expireReports } from '@/lib/reports/cacheTags'

export const maxDuration = 60

// Stops before the function limit. Anything unfinished is picked up next time.
const TIME_BUDGET_MS = 45_000

// The scheduled Blanxer sync (.github/workflows/sync.yml), the same work as
// the staff route app/api/blanxer/sync-orders. It never sends email:
// app/api/cron/emails does that afterwards.
export async function POST(request: NextRequest) {
  if (!isCronRequest(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const apiKey = process.env.BLANXER_API_KEY
  if (!apiKey) return NextResponse.json({ ok: false, error: 'BLANXER_API_KEY is not configured' }, { status: 500 })

  try {
    const result = await syncFromBlanxer(createServiceClient(), apiKey, {
      now: new Date(),
      deadline: Date.now() + TIME_BUDGET_MS,
    })
    expireAfterBlanxerSync(result)
    return NextResponse.json({ ok: true, ...result })
  } catch (err) {
    // It may have stopped after saving some orders.
    expireReports('orders', 'stock')
    return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 502 })
  }
}
