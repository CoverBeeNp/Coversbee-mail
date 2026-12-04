import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { requestPasswordReset } from '@/lib/auth/passwordReset'

// Public: reached from the login page by someone who can't log in. Answers
// the same way whether or not the email has an account, so it can't be used to
// find staff addresses.
export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as { email?: unknown } | null
  const email = typeof body?.email === 'string' ? body.email.trim() : ''
  if (!email || !email.includes('@') || email.length > 320) {
    return NextResponse.json({ ok: false, error: 'Enter a valid email address' }, { status: 400 })
  }

  try {
    await requestPasswordReset(createServiceClient(), email)
  } catch (error) {
    console.error('Password reset request failed', error)
    return NextResponse.json({ ok: false, error: 'The reset email could not be sent. Try again later.' }, { status: 500 })
  }
  return NextResponse.json({ ok: true })
}
