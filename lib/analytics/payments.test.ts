import { describe, expect, it } from 'vitest'
import { paymentKind, paymentMix } from './payments'

describe('paymentMix', () => {
  it('groups Blanxer methods whatever their case', () => {
    expect(['COD', 'QR', 'qr', 'fonepay', 'esewa', 'cash', 'Manual'].map(paymentKind)).toEqual(['cod', 'online', 'online', 'online', 'online', 'other', 'other'])
  })
  it('counts lost orders against each kind', () => {
    const order = (payment_method: string | null, is_revenue = true) => ({ order_day: '2026-12-01', payment_method, is_revenue })
    const mix = paymentMix([order('COD'), order('COD', false), order('qr'), order(null)])
    expect(mix.months).toEqual([{ month: '2026-12', cod: 2, online: 1, other: 0 }])
    expect(mix.kinds.cod).toEqual({ orders: 2, lost: 1, lostPercent: 50 })
    expect(mix.orders).toBe(3)
  })
})
