import { describe, expect, it } from 'vitest'
import { accessoryItems, makeCode, offerEnds, offerItems, orderPhones, soldBelowPrice } from './offers'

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
