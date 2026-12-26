import { describe, expect, it } from 'vitest'
import { basket, districtSales, orderTimes } from './orderPatterns'

describe('districtSales', () => {
  it('adds places up by district and keeps unknown places apart', () => {
    const order = (city: string | null, is_revenue = true) => ({ city, is_revenue, net_revenue: 100 })
    const result = districtSales([order('Pokhara'), order('Butwal'), order('butwal '), order('Bhairawa'), order('Rupandehi', false), order('C1'), order(null)])
    expect(result.districts).toEqual([
      { district: 'Rupandehi', orders: 3, revenue: 300, lost: 1, lostPercent: 25, places: [{ place: 'Butwal', orders: 2 }, { place: 'Bhairawa', orders: 1 }, { place: 'Rupandehi', orders: 0 }] },
      { district: 'Kaski', orders: 1, revenue: 100, lost: 0, lostPercent: 0, places: [{ place: 'Pokhara', orders: 1 }] },
    ])
    expect(result.orders).toBe(5)
    expect(result.unplaced).toEqual([{ place: 'C1', orders: 1 }])
  })
})

describe('orderTimes', () => {
  it('uses Nepal time and leaves out sales outside Blanxer', () => {
    // 18:30 UTC on Friday is 00:15 on Saturday in Nepal.
    const times = orderTimes([
      { created_at: '2026-12-25T18:30:00Z', channel: 'staff' },
      { created_at: '2026-12-25T18:30:00Z', channel: 'manual' },
    ])
    expect(times.busiest).toEqual({ weekday: 6, block: 0 })
    expect(times.total).toBe(1)
  })
  it('has no busiest time without orders', () => {
    expect(orderTimes([]).busiest).toBeNull()
  })
})

describe('basket', () => {
  it('averages real orders by month and counts those with several items', () => {
    const order = (order_id: string, order_day: string, net_revenue: number, is_revenue = true) => ({ order_id, order_day, net_revenue, is_revenue })
    const result = basket(
      [order('a', '2026-11-02', 100), order('b', '2026-12-01', 300), order('c', '2026-12-09', 500), order('d', '2026-12-09', 900, false)],
      [{ order_id: 'a', qty: 1 }, { order_id: 'b', qty: 1 }, { order_id: 'b', qty: 1 }, { order_id: 'c', qty: 1 }, { order_id: 'd', qty: 4 }]
    )
    expect(result.months).toEqual([{ month: '2026-11', orders: 1, averageOrder: 100 }, { month: '2026-12', orders: 2, averageOrder: 400 }])
    expect(result.averageOrder).toBe(300)
    expect(result.severalPercent).toBeCloseTo(33.3, 1)
  })
})
