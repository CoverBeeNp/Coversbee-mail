export type PaymentKind = 'cod' | 'online' | 'other'

const ONLINE = new Set(['fonepay', 'qr', 'esewa', 'khalti'])

// Blanxer's payment method, in the three groups that matter here: collected by
// the courier, paid to us online, or anything else (cash in hand, manual).
export function paymentKind(method: string): PaymentKind {
  const key = method.trim().toLowerCase()
  if (key === 'cod') return 'cod'
  return ONLINE.has(key) ? 'online' : 'other'
}

export type OrderForPayment = { order_day: string | null; payment_method: string | null; is_revenue: boolean | null }
export type PaymentMonth = { month: string } & Record<PaymentKind, number>
export type PaymentMix = {
  months: PaymentMonth[]
  // Orders by kind, and how many of them were cancelled or returned.
  kinds: Record<PaymentKind, { orders: number; lost: number; lostPercent: number }>
  orders: number
}

// Counts every order with a payment method, lost ones too, so the kinds can be
// compared on how often they fall through.
export function paymentMix(orders: OrderForPayment[]): PaymentMix {
  const months = new Map<string, PaymentMonth>()
  const kinds = { cod: { orders: 0, lost: 0, lostPercent: 0 }, online: { orders: 0, lost: 0, lostPercent: 0 }, other: { orders: 0, lost: 0, lostPercent: 0 } }
  let total = 0
  for (const order of orders) {
    if (!order.payment_method || !order.order_day) continue
    const kind = paymentKind(order.payment_method)
    const key = order.order_day.slice(0, 7)
    const month = months.get(key) ?? { month: key, cod: 0, online: 0, other: 0 }
    month[kind]++
    months.set(key, month)
    kinds[kind].orders++
    if (!order.is_revenue) kinds[kind].lost++
    total++
  }
  for (const kind of Object.values(kinds)) kind.lostPercent = kind.orders === 0 ? 0 : (kind.lost / kind.orders) * 100
  return { months: [...months.values()].sort((a, b) => a.month.localeCompare(b.month)), kinds, orders: total }
}
