import type { SupabaseClient } from '@supabase/supabase-js'

// Zoho stops a mailbox for about an hour when it sees too much sending at once.
// Trying again during that hour only makes it worse.
export const BLOCK_MINUTES = 60

export function isZohoBlock(errorMessage: string | null): boolean {
  return /unusual sending activity/i.test(errorMessage ?? '')
}

export function pausedUntil(failures: { sent_at: string; error_message: string | null }[], now: Date): Date | null {
  const blocks = failures.filter((row) => isZohoBlock(row.error_message)).map((row) => Date.parse(row.sent_at))
  if (blocks.length === 0) return null
  const until = Math.max(...blocks) + BLOCK_MINUTES * 60 * 1000
  return until > now.getTime() ? new Date(until) : null
}

// What to tell staff when sending is paused, or null when it isn't.
export async function sendingPaused(supabase: SupabaseClient, now: Date): Promise<string | null> {
  const since = new Date(now.getTime() - BLOCK_MINUTES * 60 * 1000).toISOString()
  const { data, error } = await supabase.from('email_log').select('sent_at, error_message').eq('status', 'failed').gte('sent_at', since)
  if (error) throw new Error(`Failed to check the email log: ${error.message}`)
  const until = pausedUntil(data ?? [], now)
  if (!until) return null
  const time = until.toLocaleTimeString('en-US', { timeZone: 'Asia/Kathmandu', hour: 'numeric', minute: '2-digit' })
  return `Zoho has paused this mailbox for sending too much at once. Try again after ${time}.`
}
