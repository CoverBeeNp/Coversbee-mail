import { describe, it, expect } from 'vitest'
import { returnsSummary } from './returns'

const order = (status: string | null, createdAt: string) => ({ status, createdAt })

describe('returnsSummary', () => {
  it('counts cancelled and returned orders by month, in date order', () => {
    const result = returnsSummary([
      order('Delivered', '2026-09-02T00:00:00Z'),
      order('Returned', '2026-09-03T00:00:00Z'),
      order('Cancelled', '2026-08-03T00:00:00Z'),
    ])
    expect(result.months).toEqual([
      { month: '2026-08', orders: 1, cancelled: 1, returned: 0 },
      { month: '2026-09', orders: 2, cancelled: 0, returned: 1 },
    ])
    expect(result).toMatchObject({ orders: 3, cancelled: 1, returned: 1 })
    expect(result.lostPercent).toBeCloseTo(66.67, 1)
  })

  it('handles no orders', () => {
    expect(returnsSummary([])).toMatchObject({ months: [], lostPercent: 0 })
  })
})
