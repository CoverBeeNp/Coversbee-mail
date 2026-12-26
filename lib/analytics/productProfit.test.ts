import { describe, expect, it } from 'vitest'
import { overallMargin, productProfit } from './productProfit'

const line = (product_name: string, qty: number, line_total: number, line_cost: number | null, is_revenue = true) => ({ product_name, qty, line_total, line_cost, is_revenue })

describe('productProfit', () => {
  it('groups spellings and works out margin from lines with a known cost only', () => {
    const [silicon] = productProfit([line('Silicon', 1, 1000, 400), line('SIlicon ', 1, 1000, 200), line('Silicon', 2, 2000, null)])
    expect(silicon).toMatchObject({ name: 'Silicon', units: 4, revenue: 4000, profit: 1400, marginPercent: 70, costKnownPercent: 50 })
  })
  it('leaves profit empty when no cost is known', () => {
    expect(productProfit([line('Sucker Pro', 1, 100, null)])[0]).toMatchObject({ profit: null, marginPercent: null, costKnownPercent: 0 })
  })
  it('counts lost units but not their money', () => {
    expect(productProfit([line('Ice', 3, 3000, 900), line('Ice', 1, 1000, 300, false)])[0]).toMatchObject({ units: 3, revenue: 3000, lostPercent: 25 })
  })
  it('drops products that only ever appeared in lost orders', () => {
    expect(productProfit([line('Ice', 1, 1000, 300, false)])).toEqual([])
  })
})

describe('overallMargin', () => {
  it('uses costed, real sales', () => {
    expect(overallMargin([line('A', 1, 1000, 250), line('B', 1, 1000, null), line('C', 1, 500, 500, false)])).toEqual({ marginPercent: 75, costKnownPercent: 50 })
    expect(overallMargin([]).marginPercent).toBeNull()
  })
})
