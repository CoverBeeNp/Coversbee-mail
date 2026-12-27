import { describe, expect, it } from 'vitest'
import { broughtBack } from './broughtBack'

const now = new Date('2026-12-27T00:00:00Z')
const order = (customerId: string, createdAt: string, amount = 900) => ({ customerId, createdAt, amount })

describe('broughtBack', () => {
  it('counts orders in the 60 days after the contact', () => {
    const result = broughtBack(
      [{ customerId: 'a', at: '2026-09-01T00:00:00Z' }, { customerId: 'b', at: '2026-09-01T00:00:00Z' }, { customerId: 'c', at: '2026-12-20T00:00:00Z' }],
      [order('a', '2026-08-01T00:00:00Z'), order('a', '2026-10-01T00:00:00Z'), order('a', '2026-10-05T00:00:00Z', 100), order('b', '2026-12-01T00:00:00Z')],
      now
    )
    expect(result).toMatchObject({ contacted: 3, waiting: 1, sales: 1000 })
    expect(result.back).toEqual([{ customerId: 'a', contactedAt: '2026-09-01T00:00:00Z', orderedAt: '2026-10-01T00:00:00Z', amount: 1000 }])
  })
  it('gives an order to the last contact before it', () => {
    const result = broughtBack([{ customerId: 'a', at: '2026-11-01T00:00:00Z' }, { customerId: 'a', at: '2026-11-20T00:00:00Z' }], [order('a', '2026-11-25T00:00:00Z')], now)
    expect(result.sales).toBe(900)
    expect(result.back.map((b) => b.contactedAt)).toEqual(['2026-11-20T00:00:00Z'])
  })
})
