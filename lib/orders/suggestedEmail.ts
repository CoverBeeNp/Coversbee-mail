import type { OrderStatus } from '@/lib/types'
import { isEmailedStatus, type EmailedStatus } from './orderEmails'

// The email this order is waiting for, if any. Returned orders show as
// cancelled, where the cancelled email would tell the customer something untrue.
//
// `recent` is false for orders older than UNSENT_EMAIL_DAYS: news that late
// would only confuse the customer.
export function suggestedEmail(status: OrderStatus, blanxerStatus: string | null, sent: OrderStatus[], recent: boolean): EmailedStatus | null {
  if (blanxerStatus === 'Returned' || !recent || !isEmailedStatus(status)) return null
  return sent.includes(status) ? null : status
}
