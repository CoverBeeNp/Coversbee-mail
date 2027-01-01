import { describe, expect, it } from 'vitest'
import { accessoryItems, comboCases, makeCode, offerEnds, offerItems, orderPhones, soldBelowPrice } from './offers'

const row = (product_name: string, option_name: string, price: number, stock: number) => ({ product_name, option_name, price, stock })
const rows = [
  row('Ice Case', 'Amber/iPhone 15Regular', 699, 2), row('Ice Case', 'Blush/iPhone 15Regular', 699, 0), row('Ice Case', 'Light/iPhone 16Pro', 699, 1),
  row('Sucker Pro', 'Red', 149, 5), row('Lens Guard ', 'Black/iPhone 15Plus', 199, 1),
]

describe('offerEnds', () => {
  it.each([
    ['2026-12-27T08:00:00Z', '2026-12-27T18:15:00.000Z'], // 1:45 PM in Nepal: tonight
    ['2026-12-27T15:30:00Z', '2026-12-28T18:15:00.000Z'], // 9:15 PM: tomorrow
    ['2026-12-27T18:30:00Z', '2026-12-28T18:15:00.000Z'], // 12:15 AM on the 28th: that night
  ])('ends an accessory offer at a Nepal midnight (%s)', (now, end) => {
    expect(offerEnds('received', new Date(now)).toISOString()).toBe(end)
  })
  it('gives a case offer two weeks, to the end of the last day in Nepal', () => {
    expect(offerEnds('delivered', new Date('2026-12-27T08:00:00Z')).toISOString()).toBe('2027-01-10T18:15:00.000Z')
  })
})

describe('offerItems', () => {
  it("offers the colours in stock for the customer's phone", () => {
    expect(offerItems(['Ice Case'], 20, rows, [], ['iPhone 15'])).toEqual([expect.objectContaining({ price: 699, offerPrice: 559, colours: ['Amber'], phone: 'iPhone 15', otherPhones: [] })])
  })
  it('names the phones it does fit when there is none for theirs', () => {
    expect(offerItems(['Ice Case'], 20, rows, [], ['iPhone 17'])).toEqual([expect.objectContaining({ phone: null, colours: [], otherPhones: ['iPhone 16 Pro', 'iPhone 15'] })])
  })
  it('leaves out designs with no stock', () => {
    expect(offerItems(['Shield Case'], 20, rows, [], [])).toEqual([])
  })
})

describe('accessoryItems', () => {
  it('leaves out ones for another phone and ones already bought', () => {
    expect(accessoryItems(rows, [], [{ name: 'Silicon', variant: 'iPhone 15' }]).map((i) => [i.name, i.offerPrice])).toEqual([['Sucker Pro', 142]])
    expect(accessoryItems(rows, [], [{ name: 'Sucker Pro', variant: 'Red' }])).toEqual([])
  })
})

it('reads only phones from an order', () => {
  expect(orderPhones([{ variant: 'Iphone 15promax' }, { variant: 'Red' }, { variant: null }])).toEqual(['iPhone 15 Pro Max'])
})

it('makes readable codes that differ', () => {
  const codes = Array.from({ length: 200 }, makeCode)
  expect(new Set(codes).size).toBe(200)
  for (const code of codes) expect(code).toMatch(/^BEE-[A-HJKMNP-Z2-9]{6}$/)
})

describe('soldBelowPrice', () => {
  const sold = (unitPrice: number) => ({ name: 'Ice Case', unitPrice })
  it('names a design most customers get for less than its price', () => {
    expect(soldBelowPrice(['Ice Case'], rows, [sold(350), sold(350), sold(699)])).toEqual(['Ice Case'])
  })
  it('leaves alone one sold at its price, with one exception, or not sold lately', () => {
    expect(soldBelowPrice(['Ice Case'], rows, [sold(350), sold(699), sold(699)])).toEqual([])
    expect(soldBelowPrice(['Ice Case'], rows, [])).toEqual([])
  })
})

describe('comboCases', () => {
  const now = new Date('2026-12-27T08:00:00Z')
  const listing = (name: string, listedAt: string | null, over = {}) => ({ name, slug: null, image: null, listedAt, onSale: true, categories: ['cases'], ...over })
  const accessory = listing('Sucker Pro', '2026-12-20', { categories: ['extras'] })
  const products = [listing('Ice Case', '2025-01-01'), listing('Nova', '2026-12-01'), accessory]
  const stock = [...rows, row('Nova', 'Red/iPhone 16', 1000, 3)]
  const names = (combo: ReturnType<typeof comboCases>) => combo.items.map((item) => item.name)

  it('shows new cases at the price of the two together, less 10%', () => {
    const combo = comboCases(products, stock, [{ name: 'Silicon', variant: 'iPhone 16' }], ['iPhone 16'], now)
    expect(combo.isNew).toBe(true)
    expect(combo.items).toEqual([expect.objectContaining({ name: 'Nova', price: 1149, offerPrice: 1034, phone: 'iPhone 16' })])
  })
  it('shows the latest, not called new, when nothing was added lately', () => {
    const combo = comboCases(products, rows, [], [], now)
    expect([combo.isNew, names(combo)]).toEqual([false, ['Ice Case']])
  })
  it('shows the latest that fits when the new one is not made for their phone', () => {
    const combo = comboCases(products, stock, [], ['iPhone 15'], now)
    expect([combo.isNew, names(combo), combo.items[0].phone]).toEqual([false, ['Ice Case'], 'iPhone 15'])
  })
  it('suggests nothing when no case in stock fits their phone', () => {
    expect(comboCases(products, stock, [], ['Samsung S24'], now).items).toEqual([])
  })
  it('does not call a relisted design new', () => {
    const combo = comboCases([...products, listing('Nova ', '2025-02-01', { onSale: false })], stock, [], [], now)
    expect([combo.isNew, names(combo)]).toEqual([false, ['Nova', 'Ice Case']])
  })
  it('leaves out drafts, other accessories and the design they bought', () => {
    const more = [...products, listing('Draft', '2026-12-25', { onSale: false }), listing('Strap', '2026-12-25', { categories: ['extras'] })]
    const withMore = [...stock, row('Draft', 'Red/iPhone 15', 900, 1), row('Strap', 'Red', 90, 9)]
    expect(names(comboCases(more, withMore, [], [], now))).toEqual(['Nova'])
    expect(names(comboCases(more, withMore, [{ name: 'Nova', variant: null }], [], now))).toEqual(['Ice Case'])
  })
  it('has nothing to show without the accessory in stock', () => {
    expect(comboCases(products, stock.filter((r) => r.product_name !== 'Sucker Pro'), [], [], now).items).toEqual([])
  })
})
