import { nepalMonth } from '@/lib/nepalTime'
export type OrderForReturns = {
  status: string | null
  createdAt: string
}
type ReturnsMonth = { month: string; orders: number; cancelled: number; returned: number }
export type ReturnsSummary = {
  months: ReturnsMonth[]
  orders: number
  cancelled: number
  returned: number
  lostPercent: number
}

function percent(part: number, whole: number): number {
  return whole === 0 ? 0 : (part / whole) * 100
}

export function returnsSummary(orders: OrderForReturns[]): ReturnsSummary {
  const months = new Map<string, ReturnsMonth>()

  for (const order of orders) {
    const key = nepalMonth(order.createdAt)
    const month = months.get(key) ?? { month: key, orders: 0, cancelled: 0, returned: 0 }
    month.orders++
    if (order.status === 'Cancelled') month.cancelled++
    if (order.status === 'Returned') month.returned++
    months.set(key, month)
  }

  const rows = [...months.values()].sort((a, b) => a.month.localeCompare(b.month))
  const total = rows.reduce(
    (sum, m) => ({ orders: sum.orders + m.orders, cancelled: sum.cancelled + m.cancelled, returned: sum.returned + m.returned }),
    { orders: 0, cancelled: 0, returned: 0 }
  )

  return { months: rows, ...total, lostPercent: percent(total.cancelled + total.returned, total.orders) }
}
