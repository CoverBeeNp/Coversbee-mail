import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { sendEmail } from '@/lib/zoho/client'
import { escapeHtml } from '@/lib/zoho/templates'

export { MIN_PASSWORD_LENGTH } from '@/lib/auth/passwordRules'
// Supabase sets recovery_sent_at when it creates a recovery link. A second
// request inside this window is dropped, so the form can't be used to flood a
// staff inbox or use up the Zoho mailbox's sending allowance.
const RESEND_WINDOW_MS = 5 * 60 * 1000

function appBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000').replace(/\/$/, '')
}

export function resetPageUrl(tokenHash: string): string {
  return `${appBaseUrl()}/reset-password?token_hash=${encodeURIComponent(tokenHash)}`
}

export function renderPasswordResetEmail(link: string): { subject: string; html: string } {
  const safeLink = escapeHtml(link)
  return {
    subject: 'Reset your Coversbee Data password',
    html: `
  <div style="font-family: -apple-system, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; background:#fafaf8;">
    <div style="background:#0a0a0a; padding:20px; text-align:center;">
      <img src="${appBaseUrl()}/logo.png" alt="CoversBee" width="40" height="39" style="display:block; margin:0 auto 8px; border:0;" />
      <span style="color:#fbb336; font-size:18px; font-weight:700; letter-spacing:0.02em;">Coversbee Data</span>
    </div>
    <div style="background:#ffffff; padding:24px; color:#0a0a0a; line-height:1.5;">
      <p>Someone asked to reset the password for your Coversbee Data staff account.</p>
      <p style="margin:24px 0; text-align:center;">
        <a href="${safeLink}" style="background:#fbb336; color:#0a0a0a; padding:12px 20px; border-radius:6px; font-weight:700; text-decoration:none;">Choose a new password</a>
      </p>
      <p style="font-size:13px; color:#746f63;">The link works once and expires in 1 hour. If you didn't ask for this, ignore this email and your password stays the same.</p>
    </div>
  </div>`,
  }
}

export function isRecentlySent(recoverySentAt: string | null | undefined, now: Date): boolean {
  if (!recoverySentAt) return false
  return now.getTime() - new Date(recoverySentAt).getTime() < RESEND_WINDOW_MS
}

// Never tells the caller whether the email belongs to an account: the route
// gives the same answer either way, so the form can't be used to find staff
// addresses.
export async function requestPasswordReset(
  service: SupabaseClient,
  rawEmail: string,
  now: Date = new Date()
): Promise<'sent' | 'no_account' | 'throttled'> {
  const email = rawEmail.trim().toLowerCase()

  // Staff accounts number a handful, so one page covers them all.
  const { data: list, error: listError } = await service.auth.admin.listUsers({ page: 1, perPage: 1000 })
  if (listError) throw new Error(listError.message)
  const user = list.users.find((u) => u.email?.toLowerCase() === email)
  if (!user) return 'no_account'
  if (isRecentlySent(user.recovery_sent_at, now)) return 'throttled'

  const { data, error } = await service.auth.admin.generateLink({ type: 'recovery', email: user.email! })
  if (error) throw new Error(error.message)

  const { subject, html } = renderPasswordResetEmail(resetPageUrl(data.properties.hashed_token))
  await sendEmail(service, { to: user.email!, subject, htmlBody: html })
  return 'sent'
}

export class InvalidResetLinkError extends Error {}

// The link only opens the page; the token is used up here, on the form's
// POST. Email scanners that pre-fetch links therefore can't spend it.
export async function completePasswordReset(
  service: SupabaseClient,
  tokenHash: string,
  password: string,
  anon: SupabaseClient = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
): Promise<void> {
  const { data, error } = await anon.auth.verifyOtp({ type: 'recovery', token_hash: tokenHash })
  if (error || !data.user) throw new InvalidResetLinkError(error?.message ?? 'Invalid reset link')

  const { error: updateError } = await service.auth.admin.updateUserById(data.user.id, { password })
  if (updateError) throw new Error(updateError.message)
}
