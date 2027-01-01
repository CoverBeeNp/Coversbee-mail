import { describe, expect, it } from 'vitest'
import type { BlanxerOffer } from '@/lib/blanxer/offers'
import type { RestockRow } from '@/lib/restock/restock'
import { offerOn } from './clearOffer'
import { clearStock } from './clearStock'
import { comingUp, daysAway, hamroPatroUrl, needsMoreDates, startOfferBy, type PlannerEvent } from './events'
import { eventsWithoutOffer, matchOffers } from './matchOffers'
import { offerResult } from './offerResult'

// Made-up events, stock and offers.
const today = '2027-01-30'
const event = (id: string, startsOn: string, more: Partial<PlannerEvent> = {}): PlannerEvent => ({ id, name: id, startsOn, endsOn: startsOn, toConfirm: false, note: null, skipped: false, addedByStaff: false, ...more })
const offer = (id: string, startsOn: string | null, endsOn: string | null, state: BlanxerOffer['state'] = 'scheduled'): BlanxerOffer => ({ id, name: id, kind: 'campaign', state, discount: null, startsOn, endsOn, products: [], uses: null })

describe('events', () => {
  const valentine = event('valentine', '2027-02-14')
  it('starts the offer two weeks before', () => expect(startOfferBy(valentine)).toBe('2027-01-31'))
  it('keeps an event until its last day', () => {
    const long = event('long', '2027-01-28', { endsOn: '2027-01-30' })
    expect(comingUp([valentine, long, event('over', '2027-01-29')], today).map((e) => e.id)).toEqual(['long', 'valentine'])
    expect([daysAway(long, today), daysAway(valentine, today), daysAway(event('t', '2027-01-31'), today)]).toEqual(['on now', 'in 15 days', 'tomorrow'])
  })
  it('links to the month on Hamro Patro', () => {
    expect(hamroPatroUrl('2027-08-31')).toBe('https://www.hamropatro.com/en/calendar/2084/5')
    expect(hamroPatroUrl('2040-01-01')).toBe('https://www.hamropatro.com/en')
  })
  it('asks for more dates when few are left', () => {
    expect(needsMoreDates([], today)).toBe(true)
    expect(needsMoreDates([valentine], today)).toBe(true)
    expect(needsMoreDates([valentine, event('later', '2027-06-01')], today)).toBe(false)
  })
})

describe('matchOffers', () => {
  const events = [event('valentine', '2027-02-14'), event('women', '2027-03-08'), event('dashain', '2027-09-30', { endsOn: '2027-10-10' })]
  const match = (...offers: BlanxerOffer[]) => Object.fromEntries([...matchOffers(events, offers)].map(([id, o]) => [id, o.id]))

  it('takes offers from three weeks before up to the last day', () => {
    expect(match(offer('first', '2027-01-20', '2027-01-24'))).toEqual({ valentine: 'first' })
    expect(match(offer('early', '2027-01-10', '2027-01-23'))).toEqual({})
    expect(match(offer('last', '2027-10-10', '2027-10-12'))).toEqual({ dashain: 'last' })
    expect(match(offer('late', '2027-10-11', '2027-10-12'))).toEqual({})
  })
  it('counts one for every event it is on during, or else the one nearest its end', () => {
    expect(match(offer('a', '2027-02-10', '2027-02-16'))).toEqual({ valentine: 'a' })
    expect(match(offer('b', '2027-02-10', '2027-03-08'))).toEqual({ valentine: 'b', women: 'b' })
    expect(match(offer('c', '2027-02-15', '2027-02-20'))).toEqual({ women: 'c' })
    expect(Object.fromEntries([...matchOffers([event('near', '2027-02-14'), event('far', '2027-02-20')], [offer('d', '2027-02-01', '2027-02-10')])].map(([id]) => [id, 1]))).toEqual({ near: 1 })
  })
  it('leaves out ones with no end, drafts and paused ones, and skipped events', () => {
    expect(match(offer('open', '2027-02-01', null), offer('draft', '2027-02-01', '2027-02-14', 'draft'), offer('paused', '2027-02-01', '2027-02-14', 'paused'))).toEqual({})
    expect(matchOffers([event('v', '2027-02-14', { skipped: true })], [offer('a', '2027-02-01', '2027-02-14')]).size).toBe(0)
  })
  it('shows the running one over the ended one', () => {
    expect(match(offer('old', '2027-01-25', '2027-01-29', 'ended'), offer('on', '2027-01-30', '2027-02-14', 'running'))).toEqual({ valentine: 'on' })
  })

  it('reminds only of near events with nothing on or coming', () => {
    const without = (...offers: BlanxerOffer[]) => eventsWithoutOffer(events, offers, today).map((e) => e.id)
    expect(without()).toEqual(['valentine'])
    expect(without(offer('a', '2027-02-01', '2027-02-14'))).toEqual([])
    expect(without(offer('a', '2027-01-25', '2027-01-29', 'ended'))).toEqual(['valentine'])
    expect(eventsWithoutOffer([event('v', '2027-02-14', { skipped: true }), event('far', '2027-02-21')], [], today)).toEqual([])
  })
})

describe('clearStock', () => {
  const row = (product: string, option: string, more: Partial<RestockRow>): RestockRow => ({
    product_id: product, product_name: product, variant_id: product + option, option_name: option, variant_position: null, price: 500, cost_per_item: 200, stock: 10,
    units_7: 0, units_30: 0, units_90: 0, last_sale_day: null, window_days: 90, weekly_rate: 0, weeks_left: null, order_qty: 0, order_cost: null, status: 'ok', trend: null, ...more,
  })
  const sale = (product_name: string, variant: string, order_day: string, qty = 1, is_revenue = true) => ({ product_name, variant, color: null, order_day, qty, is_revenue })
  const clear = (...rows: RestockRow[]) => clearStock(rows, [], today)

  it('lists what has stopped selling, most money first', () => {
    const rows = [
      row('Kitty', 'Pink/iPhone 13', {}),
      row('Kitty', 'Pink/iPhone 15', { stock: 20 }),
      row('Kitty', 'Black/iPhone 15', { units_90: 1 }),
      row('Carbon', 'iPhone 12', { stock: 40 }),
      row('New', 'iPhone 17', { window_days: 30 }),
      row('Gone', 'iPhone 17', { stock: 0 }),
    ]
    expect(clearStock(rows, [sale('Carbon', 'iPhone 12', '2026-07-02')], today)).toMatchObject([
      { design: 'Carbon', units: 40, cost: 8000, lastSale: '2026-07-02' },
      { design: 'Kitty', units: 30, cost: 6000, lastSale: null, phones: ['iPhone 15', 'iPhone 13'] },
    ])
  })

  it('leaves out a design that still sells, even its phones that do not', () => {
    const rows = [row('Star', 'iPhone 11', { stock: 300 }), row('Star', 'iPhone 17', { units_90: 10 })]
    const designs = (...lines: ReturnType<typeof sale>[]) => clearStock(rows, lines, today).map((d) => d.design)
    expect(designs(sale('Star', 'iPhone 17', '2027-01-10', 6), sale('Star', 'iPhone 17', '2026-12-10', 4))).toEqual([])
    expect(designs(sale('Star', 'iPhone 17', '2027-01-10', 9))).toEqual(['Star'])
    // Cancelled and older sales don't count.
    expect(designs(sale('Star', 'iPhone 17', '2027-01-10', 50, false), sale('Star', 'iPhone 17', '2026-10-01', 50))).toEqual(['Star'])
  })

  it('works out the offer, and shows a loss and the lowest price', () => {
    const [design] = clear(row('Kitty', 'A/iPhone 13', { price: 500, cost_per_item: 410 }), row('Kitty', 'B/iPhone 13', { price: 600, cost_per_item: 300 }))
    expect(offerOn(design, 20)).toEqual({ now: [500, 600], offer: [400, 480], left: -10, lowest: 410 })
    expect(offerOn(design, 10).left).toBe(40)
  })

  it('says when no cost is entered, and when the 20% code covers it', () => {
    const [design] = clear(row('Ice Case', 'iPhone 16', { cost_per_item: 0 }))
    expect(design).toMatchObject({ cost: 0, unitsWithoutCost: 10, codePercent: 20 })
    expect(offerOn(design, 20)).toMatchObject({ left: null, lowest: null })
  })
})

describe('offerResult', () => {
  const line = (order_day: string, qty: number, line_cost: number | null = qty * 200, product_name = 'Kitty', is_revenue = true) => ({ order_day, qty, line_cost, line_total: qty * 500, product_name, is_revenue })
  const lines = [line('2027-02-01', 2), line('2027-02-14', 1), line('2027-02-15', 9), line('2027-01-31', 1), line('2027-01-18', 1), line('2027-01-17', 9), line('2027-02-05', 9, 0, 'Other'), line('2027-02-05', 9, 0, 'Kitty', false)]
  it('compares the same products over the same number of days before', () => {
    expect(offerResult(lines, ['Kitty'], '2027-02-01', '2027-02-14')).toEqual({ during: { units: 3, profit: 900 }, before: { units: 2, profit: 600 } })
  })
  it('has no profit when a cost is missing, and no result without products', () => {
    expect(offerResult([line('2027-02-01', 2, null)], ['Kitty'], '2027-02-01', '2027-02-14')?.during).toEqual({ units: 2, profit: null })
    expect(offerResult(lines, [], '2027-02-01', '2027-02-14')).toBeNull()
  })
})
