import { describe, expect, it } from 'vitest'
import { packRows, unpackRows } from './packRows'

describe('packRows', () => {
  it('gives back the same rows, including nulls and non-English text', () => {
    const rows = [{ id: 'a', total: 12.5, note: null, name: 'केस' }, { id: 'b', total: 0, note: 'x', items: [{ qty: 1 }] }]
    expect(unpackRows(packRows(rows))).toEqual(rows)
    expect(unpackRows(packRows([]))).toEqual([])
  })

  it('keeps 20,000 orders under the 2 MB limit of one saved entry', () => {
    const rows = Array.from({ length: 20_000 }, (_, i) => ({
      id: crypto.randomUUID(),
      blanxer_order_number: String(i),
      customer_id: crypto.randomUUID(),
      total: 900 + (i % 700),
      status: 'Delivered',
      created_at: new Date(1_750_000_000_000 + i * 3_517_123).toISOString(),
      parsed_items: [{ name: `Case ${i % 30}`, color: 'Black', variant: `iPhone ${i % 14}`, qty: 1, lineTotal: 900 }],
    }))
    expect(packRows(rows).length).toBeLessThan(2 * 1024 * 1024)
  })
})
