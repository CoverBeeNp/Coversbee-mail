import type { OrderStatus } from '@/lib/types'

const NEXT_STATUS: Partial<Record<OrderStatus, OrderStatus>> = {
  received: 'dispatched',
  dispatched: 'out_for_delivery',
  out_for_delivery: 'delivered',
}

// The email to offer first. Sync moves orders forward without emailing, so an
// order can sit at a status its customer was never told about: that email comes
// before the next step's. Received is left out, because staff don't send it for
// synced orders (see unsentEmails.ts), and Returned orders show as cancelled,
// where the cancelled email would tell the customer something untrue.
//
// `recent` is false for orders older than UNSENT_EMAIL_DAYS: news that late
// would only confuse the customer.
export function suggestedEmail(status: OrderStatus, blanxerStatus: string | null, sent: OrderStatus[], recent: boolean): OrderStatus | null {
  if (blanxerStatus === 'Returned') return null
  if (recent && status !== 'received' && !sent.includes(status)) return status
  return NEXT_STATUS[status] ?? null
}
