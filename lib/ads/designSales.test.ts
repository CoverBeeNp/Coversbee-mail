import { describe, expect, it } from 'vitest'
import { unitsByDesign } from './designSales'

describe('unitsByDesign', () => {
  it('adds spellings of one design together, within the dates and without lost orders', () => {
    const line = (product_name: string, order_day: string, qty: number, is_revenue = true) => ({ product_name, order_day, qty, is_revenue })
    const units = unitsByDesign([line('Desert', '2026-12-02', 1), line('Desert Case', '2026-12-03', 2), line('Desert', '2026-11-01', 9), line('Desert', '2026-12-04', 5, false)], '2026-12-01', '2026-12-31')
    expect([...units]).toEqual([['desert', 3]])
  })
})
