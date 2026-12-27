export const BACK_WITHIN_DAYS = 60
const DAY_MS = 24 * 60 * 60 * 1000

export type Contact = { customerId: string; at: string }
export type LaterOrder = { customerId: string | null; createdAt: string; amount: number }
export type CameBack = { customerId: string; contactedAt: string; orderedAt: string; amount: number }

export type BroughtBack = {
  contacted: number
  // Still inside BACK_WITHIN_DAYS with no order yet.
  waiting: number
  sales: number
  back: CameBack[]
}

// Who ordered again within BACK_WITHIN_DAYS of being contacted. An order counts
// for the last contact before it, so one order never counts twice.
export function broughtBack(contacts: Contact[], orders: LaterOrder[], now: Date): BroughtBack {
  const byCustomer = new Map<string, LaterOrder[]>()
  for (const order of orders) if (order.customerId) byCustomer.set(order.customerId, [...(byCustomer.get(order.customerId) ?? []), order])
  const times = new Map<string, number[]>()
  for (const contact of contacts) times.set(contact.customerId, [...(times.get(contact.customerId) ?? []), Date.parse(contact.at)])

  const result: BroughtBack = { contacted: contacts.length, waiting: 0, sales: 0, back: [] }
  for (const contact of contacts) {
    const at = Date.parse(contact.at)
    const next = Math.min(at + BACK_WITHIN_DAYS * DAY_MS, ...times.get(contact.customerId)!.filter((time) => time > at))
    const after = (byCustomer.get(contact.customerId) ?? [])
      .filter((order) => Date.parse(order.createdAt) > at && Date.parse(order.createdAt) <= next)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    if (after.length > 0) {
      const amount = after.reduce((sum, order) => sum + order.amount, 0)
      result.sales += amount
      result.back.push({ customerId: contact.customerId, contactedAt: contact.at, orderedAt: after[0].createdAt, amount })
    } else if (now.getTime() < at + BACK_WITHIN_DAYS * DAY_MS) result.waiting++
  }
  result.back.sort((a, b) => b.orderedAt.localeCompare(a.orderedAt))
  return result
}
