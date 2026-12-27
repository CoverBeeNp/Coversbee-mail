import { describe, expect, it } from 'vitest'
import { toRestockRow, type RestockRow } from './restock'
import { costByAge, discountRoom, lastSaleByName, slowCsv, slowGroups, slowStyles, slowTotal } from './slowStock'

const TODAY = '2026-12-25'

function row(values: Partial<RestockRow>): RestockRow {
  return toRestockRow({ product_id: 'p', product_name: 'Silicon', variant_id: 'v', option_name: 'Black/iPhone 15', cost_per_item: 200, price: 900, stock: 2, window_days: 90, status: 'no_recent_sales', ...values })
}

function sold(order_day: string, values = {}) {
  return { product_name: 'SIlicon', color: 'Black', variant: 'Iphone 15', order_day, is_revenue: true, ...values }
}

describe('slowStyles', () => {
  it('keeps stock with no sale in 90 days, most money first', () => {
    const styles = slowStyles(
      [
        row({ variant_id: 'small', stock: 1 }),
        row({ variant_id: 'big', stock: 5 }),
        row({ variant_id: 'selling', units_90: 1, last_sale_day: '2026-12-01' }),
        row({ variant_id: 'empty', stock: 0 }),
        row({ variant_id: 'below zero', stock: -1 }),
        row({ variant_id: 'new', window_days: 52 }),
      ],
      new Map(),
      TODAY
    )
    expect(styles.map((s) => [s.id, s.cost])).toEqual([['big', 1000], ['small', 200]])
  })
  it('sorts by how long ago the last sale was', () => {
    const age = (last_sale_day: string | null) => slowStyles([row({ last_sale_day })], new Map(), TODAY)[0]?.age
    expect(age('2026-09-27')).toBeUndefined()
    expect(age('2026-09-26')).toBe('recent')
    expect(age('2026-06-29')).toBe('recent')
    expect(age('2026-06-28')).toBe('long')
    expect(age(null)).toBe('none')
  })
  it('finds sales made under an older listing by name', () => {
    expect(slowStyles([row({})], lastSaleByName([sold('2026-02-07'), sold('2026-01-02')]), TODAY)[0]).toMatchObject({ lastSale: '2026-02-07', age: 'long' })
    // Sold this month under the old listing, so not slow.
    expect(slowStyles([row({})], lastSaleByName([sold('2026-12-02')]), TODAY)).toEqual([])
    // The listing was renamed when the case turned out to fit a second phone.
    expect(slowStyles([row({ option_name: 'Black/iPhone 17/18 Pro' })], lastSaleByName([sold('2026-02-07', { variant: 'iPhone 17Pro' })]), TODAY)[0].lastSale).toBe('2026-02-07')
    // Cancelled orders and other phones don't count.
    expect(slowStyles([row({})], lastSaleByName([sold('2026-12-02', { is_revenue: false }), sold('2026-12-02', { variant: 'iPhone 14' })]), TODAY)[0].age).toBe('none')
  })
})

describe('totals', () => {
  const styles = slowStyles(
    [row({ variant_id: 'a', stock: 3 }), row({ variant_id: 'b', stock: 4, cost_per_item: null }), row({ variant_id: 'c', product_name: 'Ice Case', option_name: 'Pink/iPhone 14/15' })],
    new Map(),
    TODAY
  )
  it('counts units with no cost apart', () => {
    expect(slowTotal(styles)).toEqual({ styles: 3, units: 9, cost: 1000, unitsWithoutCost: 4 })
  })
  it('groups by design and by each phone a case fits', () => {
    expect(slowGroups(styles, 'design').map((g) => [g.name, g.cost])).toEqual([['Silicon', 600], ['Ice Case', 400]])
    expect(slowGroups(styles, 'phone').map((g) => [g.name, g.cost, g.units])).toEqual([['iPhone 15', 1000, 9], ['iPhone 14', 400, 2]])
  })
  it('exports the list', () => {
    expect(slowCsv(styles).split('\r\n')[1]).toBe('Silicon,Black,iPhone 15,3,None on record,900,600')
  })
})

describe('money in slow stock', () => {
  const styles = slowStyles(
    [
      row({ variant_id: 'a', stock: 3, last_sale_day: '2026-08-01' }),
      row({ variant_id: 'b', stock: 1, option_name: 'Pink/iPhone 14' }),
      row({ variant_id: 'c', stock: 5, option_name: 'Blue/iPhone 13', cost_per_item: null }),
    ],
    new Map(),
    TODAY
  )
  it('splits the cost by age', () => {
    expect(costByAge(styles)).toEqual({ recent: 600, long: 0, none: 200 })
  })
  it('works out the discount from styles with a cost and a price', () => {
    const room = discountRoom(styles)
    expect(room.fullPrice).toBe(3600)
    expect(room.percent).toBeCloseTo(77.8, 1)
    expect(discountRoom([]).percent).toBeNull()
  })
})
