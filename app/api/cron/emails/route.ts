import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { isCronRequest } from '@/lib/auth/cronSecret'
import { sendAutomaticEmails } from '@/lib/email/automaticEmails'

export const maxDuration = 60

// Stops before the function limit. Anything unsent goes out next time.
const TIME_BUDGET_MS = 40_000

// Sends the order emails turned on in the Email log. Called after each
// scheduled Blanxer sync (migration 0028 and .github/workflows/sync.yml).
export async function POST(request: NextRequest) {
  if (!isCronRequest(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  try {
    const result = await sendAutomaticEmails(createServiceClient(), { now: new Date(), deadline: Date.now() + TIME_BUDGET_MS })
    // A failed answer also fails the GitHub run, which emails the repository's owner.
    const ok = result.errors.length === 0
    return NextResponse.json({ ok, ...result }, { status: ok ? 200 : 502 })
  } catch (err) {
    return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 502 })
  }
}
