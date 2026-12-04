import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { completePasswordReset, InvalidResetLinkError, MIN_PASSWORD_LENGTH } from '@/lib/auth/passwordReset'

// Public: the reset link's token is the proof of identity here.
export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as { tokenHash?: unknown; password?: unknown } | null
  const tokenHash = typeof body?.tokenHash === 'string' ? body.tokenHash : ''
  const password = typeof body?.password === 'string' ? body.password : ''
  if (!tokenHash) {
    return NextResponse.json({ ok: false, error: 'This reset link is incomplete. Ask for a new one.' }, { status: 400 })
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return NextResponse.json({ ok: false, error: `Use at least ${MIN_PASSWORD_LENGTH} characters.` }, { status: 400 })
  }

  try {
    await completePasswordReset(createServiceClient(), tokenHash, password)
  } catch (error) {
    if (error instanceof InvalidResetLinkError) {
      return NextResponse.json({ ok: false, error: 'This reset link has expired or was already used. Ask for a new one.' }, { status: 400 })
    }
    console.error('Password reset failed', error)
    return NextResponse.json({ ok: false, error: 'The password could not be changed. Try again later.' }, { status: 500 })
  }
  return NextResponse.json({ ok: true })
}
