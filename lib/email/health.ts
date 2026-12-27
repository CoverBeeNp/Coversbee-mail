import { isEmailedStatus } from '@/lib/orders/orderEmails'
import { isZohoBlock } from '@/lib/zoho/block'

export const HEALTH_DAYS = 30

export type HealthLog = { order_id: string | null; type: string; template_used: string; status: string; sent_at: string; error_message: string | null }
export type HealthOrder = { id: string; status: string; blanxer_status: string | null; hasEmail: boolean }

export type EmailHealth = {
  sent: number
  failed: number
  // Finished orders, by whether their customer was told.
  told: number
  waiting: number
  noAddress: number
  reasons: { reason: string; count: number }[]
}

export function failureReason(message: string | null): string {
  if (/no email on file/i.test(message ?? '')) return 'No email address for the customer'
  if (isZohoBlock(message)) return 'Zoho paused sending'
  if (/oauth|invalid_client|token|reconnect/i.test(message ?? '')) return 'Zoho login needs reconnecting'
  return 'Zoho refused the email'
}

// `log` and `orders` cover the last HEALTH_DAYS. Emails sent for those orders
// can only be as recent, so the two agree.
export function emailHealth(log: HealthLog[], orders: HealthOrder[]): EmailHealth {
  const sent = log.filter((row) => row.status === 'sent')
  const failed = log.filter((row) => row.status === 'failed')
  const sentFor = new Set(sent.map((row) => `${row.order_id}:${row.template_used}`))
  const finished = orders.filter((order) => isEmailedStatus(order.status) && order.blanxer_status !== 'Returned')
  const told = finished.filter((order) => sentFor.has(`${order.id}:${order.status}`))
  const untold = finished.filter((order) => !told.includes(order))
  const reasons = new Map<string, number>()
  for (const row of failed) reasons.set(failureReason(row.error_message), (reasons.get(failureReason(row.error_message)) ?? 0) + 1)
  return {
    sent: sent.length,
    failed: failed.length,
    told: told.length,
    waiting: untold.filter((order) => order.hasEmail).length,
    noAddress: untold.filter((order) => !order.hasEmail).length,
    reasons: [...reasons.entries()].map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count),
  }
}
