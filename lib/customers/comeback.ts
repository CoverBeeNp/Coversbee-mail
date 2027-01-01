'use server'

import { createServiceClient } from '@/lib/supabase/server'
import { requireUser } from '@/lib/auth/requireUser'
import { nepalToday } from '@/lib/nepalTime'
import { sendingPaused } from '@/lib/zoho/block'
import { sendEmail } from '@/lib/zoho/client'
import { renderComebackEmail } from '@/lib/zoho/templates'
import { hasUnsubscribed } from './unsubscribed'
import { COMEBACK_DAILY_LIMIT, COMEBACK_GAP_DAYS, COMEBACK_TEMPLATE, COMEBACK_TEMPLATES, comebackProblem } from './comebackText'

// Emails one past customer. Returns what went wrong, or null when it was sent.
export async function sendComeback(customerId: string, subject: string, message: string): Promise<string | null> {
  await requireUser()
  if (typeof customerId !== 'string') return 'Pick a customer.'
  const problem = comebackProblem(subject, message)
  if (problem) return problem

  const supabase = createServiceClient()
  const now = new Date()
  const paused = await sendingPaused(supabase, now)
  if (paused) return paused

  const since = new Date(now.getTime() - COMEBACK_GAP_DAYS * 24 * 60 * 60 * 1000).toISOString()
  const [customer, recent] = await Promise.all([
    supabase.from('customers').select('id, name, email, subscribed_to_marketing').eq('id', customerId).maybeSingle(),
    supabase.from('email_log').select('customer_id, sent_at').in('template_used', COMEBACK_TEMPLATES).eq('status', 'sent').gte('sent_at', since),
  ])
  if (customer.error || recent.error) return `Couldn't check this customer: ${(customer.error ?? recent.error)!.message}`
  if (!customer.data?.email) return 'This customer has no email address.'
  if (!customer.data.subscribed_to_marketing || (await hasUnsubscribed(supabase, customer.data.email))) return 'This customer unsubscribed, so they can only get emails about their orders.'
  if (recent.data.some((row) => row.customer_id === customerId)) return `This customer already had one in the last ${COMEBACK_GAP_DAYS} days.`
  const today = nepalToday(now)
  if (recent.data.filter((row) => nepalToday(new Date(row.sent_at)) === today).length >= COMEBACK_DAILY_LIMIT) {
    return `${COMEBACK_DAILY_LIMIT} have gone out today. Send the rest tomorrow, so Zoho doesn't block the mailbox.`
  }

  const log = { customer_id: customerId, type: 'marketing', template_used: COMEBACK_TEMPLATE } as const
  let messageId: string
  try {
    const html = renderComebackEmail({ customerName: customer.data.name, message: message.trim(), customerId })
    messageId = (await sendEmail(supabase, { to: customer.data.email, subject: subject.trim(), htmlBody: html })).messageId
  } catch (err) {
    await supabase.from('email_log').insert({ ...log, status: 'failed', error_message: (err as Error).message })
    return `The email wasn't sent: ${(err as Error).message}`
  }
  const { error } = await supabase.from('email_log').insert({ ...log, status: 'sent', zoho_message_id: messageId })
  return error ? `The email was sent, but not recorded, so don't send it again: ${error.message}` : null
}
