import type { SupabaseClient } from '@supabase/supabase-js'
import { isEmailedStatus } from './orderEmails'

type LoggedEmail = { id: string; order_id: string | null; template_used: string; status: string; sent_at: string }

// Failed emails still waiting to be fixed. A retry adds a new row and leaves
// the failed one as history, so a failure counts as fixed once the same email
// has gone out for that order. Several failures of one email count once: only
// the latest is returned. Emails the app no longer sends have nothing to fix.
export function openFailures<T extends LoggedEmail>(rows: T[]): T[] {
  const key = (row: LoggedEmail) => `${row.order_id}:${row.template_used}`
  const lastSent = new Map<string, number>()
  for (const row of rows) {
    if (row.status === 'sent') lastSent.set(key(row), Math.max(lastSent.get(key(row)) ?? 0, Date.parse(row.sent_at)))
  }
  const latest = new Map<string, T>()
  for (const row of rows) {
    if (row.status !== 'failed' || !isEmailedStatus(row.template_used) || (lastSent.get(key(row)) ?? 0) > Date.parse(row.sent_at)) continue
    const current = latest.get(key(row))
    if (!current || Date.parse(row.sent_at) > Date.parse(current.sent_at)) latest.set(key(row), row)
  }
  return [...latest.values()]
}

const COLUMNS = 'id, order_id, template_used, status, sent_at'

export async function countOpenFailures(supabase: SupabaseClient, sinceIso: string): Promise<number> {
  const { data: failed, error } = await supabase
    .from('email_log')
    .select(COLUMNS)
    .eq('type', 'transactional')
    .eq('status', 'failed')
    .gte('sent_at', sinceIso)
  if (error) throw new Error(`Failed to load failed emails: ${error.message}`)
  if (!failed || failed.length === 0) return 0
  const orderIds = [...new Set(failed.map((row) => row.order_id).filter(Boolean))]
  const { data: sent, error: sentError } = await supabase
    .from('email_log')
    .select(COLUMNS)
    .eq('type', 'transactional')
    .eq('status', 'sent')
    .in('order_id', orderIds)
  if (sentError) throw new Error(`Failed to load sent emails: ${sentError.message}`)
  return openFailures([...failed, ...(sent ?? [])] as LoggedEmail[]).length
}
