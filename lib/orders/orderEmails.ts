import type { OrderStatus } from '@/lib/types'

// The only steps customers are emailed about: the end of an order. Staff
// stopped sending the ones before it, so the app no longer offers them.
export type EmailedStatus = Extract<OrderStatus, 'delivered' | 'cancelled'>
export const EMAILED_STATUSES: EmailedStatus[] = ['delivered', 'cancelled']

export function isEmailedStatus(status: string | null): status is EmailedStatus {
  return EMAILED_STATUSES.includes(status as EmailedStatus)
}
