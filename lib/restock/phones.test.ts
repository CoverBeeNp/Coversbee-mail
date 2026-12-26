import { describe, expect, it } from 'vitest'
import { gapGrid, newestFirst, phonesOf, stockByPhone, stockValue } from './phones'
import { toRestockRow, type RestockRow } from './restock'

function row(values: Partial<RestockRow>): RestockRow {
  return toRestockRow({ product_id: 'p', product_name: 'Shield', variant_id: 'v', option_name: 'Black/iPhone 15', cost_per_item: 200, stock: 0, status: 'no_recent_sales', ...values })
}

describe('phonesOf', () => {
  it('reads hand-typed names as one phone', () => {
    for (const name of ['iPhone 16Promax', 'Iphone 16promax', 'iPhone 16 Pro Max']) expect(phonesOf(name)).toEqual(['iPhone 16 Pro Max'])
    expect(phonesOf('iPhone 15Regular')).toEqual(['iPhone 15'])
    expect(phonesOf("iPhone 13Pro '")).toEqual(['iPhone 13 Pro'])
    expect(phonesOf('iPhone XSmax')).toEqual(['iPhone XS Max'])
    expect(phonesOf('Samsung Galaxy S24 Ultra')).toEqual(['Samsung S24 Ultra'])
    expect(phonesOf('Samsung S23Fe')).toEqual(['Samsung S23 FE'])
  })
  it('splits a case that fits several phones', () => {
    expect(phonesOf('iPhone 17/18 Promax')).toEqual(['iPhone 17 Pro Max', 'iPhone 18 Pro Max'])
    expect(phonesOf('iPhone 14/15Plus')).toEqual(['iPhone 14 Plus', 'iPhone 15 Plus'])
    expect(phonesOf('iPhone 12/12Pro')).toEqual(['iPhone 12', 'iPhone 12 Pro'])
    expect(phonesOf('iPhone 13/14/15')).toEqual(['iPhone 13', 'iPhone 14', 'iPhone 15'])
    expect(phonesOf('iPhone X/XS')).toEqual(['iPhone X', 'iPhone XS'])
  })
  it('keeps names it cannot read', () => {
    expect(phonesOf('Pixel  8')).toEqual(['Pixel 8'])
    expect(phonesOf(null)).toEqual([])
  })
})

describe('stockByPhone', () => {
  const rows = [
    row({ variant_id: 'a', option_name: 'Black/iPhone 17/18 Pro', status: 'out', units_90: 3, order_qty: 4, order_cost: 800 }),
    row({ variant_id: 'b', option_name: 'Pink/iPhone 17Pro', stock: 5, status: 'ok', units_90: 2 }),
    row({ variant_id: 'c', option_name: 'Blue/iPhone 17 Pro', last_sale_day: '2026-05-01' }),
    row({ variant_id: 'd', option_name: 'Red/iPhone 17 Pro' }),
    row({ variant_id: 'e', product_name: 'SIlicon', option_name: 'Gray', stock: -1, status: 'reorder' }),
  ]
  it('puts a shared case under each phone and says why a style is empty', () => {
    const [first, second, third] = stockByPhone(rows)
    expect(first).toMatchObject({ phone: 'iPhone 17 Pro', soldOut: 1, stock: 5, units90: 5, orderQty: 4, orderCost: 800 })
    expect(first.styles.map((s) => [s.colour, s.state])).toEqual([['Black', 'sold_out'], ['Pink', 'in_stock'], ['Blue', 'quiet'], ['Red', 'never']])
    expect(second).toMatchObject({ phone: 'iPhone 18 Pro', soldOut: 1 })
    expect(third).toMatchObject({ phone: 'No phone given', low: 1, stock: 0 })
    expect(third.styles[0].design).toBe('Silicon')
  })
  it('counts sold-out colours per design, without those never stocked', () => {
    expect(gapGrid(stockByPhone(rows))).toEqual({
      designs: ['Shield'],
      rows: [{ phone: 'iPhone 17 Pro', cells: [{ soldOut: 1, styles: 3 }] }, { phone: 'iPhone 18 Pro', cells: [{ soldOut: 1, styles: 1 }] }],
      max: 1,
    })
  })
})

describe('newestFirst', () => {
  it('puts the newest iPhone first and unread names last', () => {
    const names = ['Pixel 8', 'Samsung S25', 'iPhone XR', 'iPhone 11', 'iPhone 17'].map((phone) => ({ phone }))
    expect(names.sort(newestFirst).map((n) => n.phone)).toEqual(['iPhone 17', 'iPhone 11', 'iPhone XR', 'Samsung S25', 'Pixel 8'])
  })
})

describe('stockValue', () => {
  it('adds up cost, treats negative stock as none and keeps uncosted units apart', () => {
    expect(stockValue([row({ stock: 3 }), row({ stock: -2 }), row({ stock: 4, cost_per_item: null })])).toEqual({ units: 7, cost: 600, unitsWithoutCost: 4 })
  })
})
