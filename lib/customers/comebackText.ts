// The come-back email: what it says to begin with, and how often one can go out.
export const COMEBACK_TEMPLATE = 'comeback'
// With the one the app sends after 8 weeks. Both share the limits below.
export const COMEBACK_TEMPLATES = [COMEBACK_TEMPLATE, 'eight_weeks']
// Few and spread out, because Zoho blocks a mailbox that sends in bursts.
export const COMEBACK_DAILY_LIMIT = 10
export const COMEBACK_GAP_DAYS = 60
export const MAX_SUBJECT = 120
export const MAX_MESSAGE = 2000

export const COMEBACK_SUBJECT = 'Time for a new case?'

export function comebackMessage(design: string | null, phone: string | null): string {
  return [
    `Thank you for ordering ${design ? `your ${design}` : 'your case'} from CoversBee. It has been a while, so we wanted to check in.`,
    phone ? `Are you still using your ${phone}? Reply with your phone model and we will tell you which designs we have for it.` : 'Reply with your phone model and we will tell you which designs we have for it.',
  ].join('\n\n')
}

export function comebackProblem(subject: unknown, message: unknown): string | null {
  if (typeof subject !== 'string' || !subject.trim()) return 'Write a subject.'
  if (typeof message !== 'string' || !message.trim()) return 'Write a message.'
  if (subject.length > MAX_SUBJECT) return `Keep the subject under ${MAX_SUBJECT} letters.`
  if (message.length > MAX_MESSAGE) return `Keep the message under ${MAX_MESSAGE} letters.`
  return null
}
