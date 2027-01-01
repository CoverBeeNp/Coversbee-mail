import { nepalToday } from '@/lib/nepalTime'
import { formatMonthLong } from '@/lib/format'
import { eventAnchor } from '@/lib/planner/events'
import { previousMonthKey } from '@/lib/statements/monthKey'

export type TodoGroup = 'Orders' | 'Emails' | 'Offers' | 'Finance'
export type Todo = { group: TodoGroup; label: string; count: number | null; href: string }

export type TodoInput = {
  received: number
  dispatched: number
  outForDelivery: number
  lateOrders: number
  unsentEmails: number
  failedSends: number
  statementMonths: string[]
  // Events coming up with no offer in Blanxer.
  eventsWithoutOffer: { id: string; name: string }[]
  now: Date
}

// Grouped by area, in working order. Anything with nothing to do is left out,
// so an empty list really does mean the day's work is done.
export function buildTodos(input: TodoInput): Todo[] {
  const candidates: (Todo & { due: boolean })[] = [
    { group: 'Orders', label: 'Dispatch', count: input.received, href: '/orders?status=received', due: input.received > 0 },
    { group: 'Orders', label: 'Follow up', count: input.dispatched, href: '/orders?status=dispatched', due: input.dispatched > 0 },
    { group: 'Orders', label: 'Confirm delivery', count: input.outForDelivery, href: '/orders?status=out_for_delivery', due: input.outForDelivery > 0 },
    { group: 'Orders', label: 'Chase late orders', count: input.lateOrders, href: '/overview#late', due: input.lateOrders > 0 },
    { group: 'Emails', label: 'Send order emails', count: input.unsentEmails, href: '/orders?email=unsent', due: input.unsentEmails > 0 },
    { group: 'Emails', label: 'Fix failed emails', count: input.failedSends, href: '/email-log?show=failed', due: input.failedSends > 0 },
  ]

  for (const event of input.eventsWithoutOffer) {
    candidates.push({ group: 'Offers', label: `Set up an offer for ${event.name}`, count: null, href: `/planner#${eventAnchor(event.id)}`, due: true })
  }

  const lastMonth = previousMonthKey(nepalToday(input.now).slice(0, 7))
  candidates.push({
    group: 'Finance',
    label: `Close ${formatMonthLong(lastMonth)}`,
    count: null,
    href: `/finance/statements/${lastMonth}/close`,
    due: !input.statementMonths.includes(lastMonth),
  })

  return candidates.filter((todo) => todo.due).map(({ group, label, count, href }) => ({ group, label, count, href }))
}
