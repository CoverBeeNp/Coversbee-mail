import { describe, expect, it } from 'vitest'
import type { LineFact, OrderFact } from '@/lib/reports/cachedReports'
import type { RestockRow } from '@/lib/restock/restock'
import type { Report, ReportRow } from './googleAnalytics'
import { cartPicks, caseRows, cityLabel, isDay, pageLabel, readTraffic, shopEventRange, sourceLabel, trafficRange, trafficRequests, trend, websiteOrderDays, SHOP_EVENTS_FROM } from './traffic'

const report = (rows: ReportRow[], thresholded = false): Report => ({ rows, timeZone: 'Asia/Kathmandu', thresholded })

describe('dates', () => {
  it('accepts real days only', () => {
    expect(isDay('2026-12-27')).toBe(true)
    for (const bad of [undefined, '', '2026-02-30', '27/12/2026', 'today']) expect(isDay(bad)).toBe(false)
  })

  it('stops at today and is null when nothing is left', () => {
    expect(trafficRange('2026-12-01', '2027-01-31', '2026-12-28')).toEqual({ start: '2026-12-01', end: '2026-12-28' })
    expect(trafficRange(undefined, undefined, '2026-12-28')!.end).toBe('2026-12-28')
    expect(trafficRange('2026-12-20', '2026-12-10', '2026-12-28')).toBeNull()
    expect(trafficRange('2027-01-05', undefined, '2026-12-28')).toBeNull()
  })

  it('asks for shop events only from the day they began', () => {
    expect(shopEventRange({ start: '2026-11-01', end: '2026-12-31' })).toEqual({ start: SHOP_EVENTS_FROM, end: '2026-12-31' })
    expect(shopEventRange({ start: '2026-11-01', end: '2026-11-30' })).toBeNull()
    expect(trafficRequests({ start: '2026-11-01', end: '2026-11-30' })).not.toHaveProperty('events')
    const requests = trafficRequests({ start: '2026-11-01', end: '2026-12-31' })
    expect(requests.totals!.dateRanges).toEqual([{ startDate: '2026-11-01', endDate: '2026-12-31' }])
    for (const name of ['events', 'items', 'cartOptions'] as const) expect(requests[name]!.dateRanges).toEqual([{ startDate: SHOP_EVENTS_FROM, endDate: '2026-12-31' }])
  })
})

describe('Nepal only', () => {
  it('asks for visits from Nepal in every report but the count by country', () => {
    const { countries, ...rest } = trafficRequests({ start: '2026-11-01', end: '2026-12-31' })
    expect(countries!.dimensionFilter).toBeUndefined()
    expect(Object.keys(rest)).toHaveLength(9)
    for (const request of Object.values(rest)) expect(JSON.stringify(request.dimensionFilter)).toContain('{"fieldName":"countryId","inListFilter":{"values":["NP"]}}')
    expect(JSON.stringify(rest.events!.dimensionFilter)).toContain('add_to_cart')
  })

  it('counts visits from anywhere else, or nowhere known, apart', () => {
    const countries = report([{ countryId: 'NP', sessions: '14' }, { countryId: 'US', sessions: '5' }, { countryId: '(not set)', sessions: '2' }])
    expect(readTraffic({ countries }).elsewhere).toBe(7)
    expect(readTraffic({}).elsewhere).toBe(0)
  })
})

describe('sourceLabel', () => {
  it.each([
    ['Organic Social', 'l.instagram.com', 'Instagram'],
    ['Paid Social', 'ig', 'Instagram ads'],
    ['Organic Social', 'm.facebook.com', 'Facebook'],
    ['Organic Search', 'google', 'Google'],
    ['Direct', '(direct)', 'Direct or unknown'],
    ['Unassigned', '(not set)', 'Direct or unknown'],
    ['Referral', 'example.com', 'example.com'],
  ])('%s from %s is %s', (channel, source, label) => expect(sourceLabel(channel, source)).toBe(label))
})

describe('readTraffic', () => {
  const totals = report([{ activeUsers: '10', sessions: '14' }])
  const daily = report([{ date: '20261228', sessions: '9' }, { date: '20261227', sessions: '5' }])
  const source = (name: string, sessions: string) => ({ sessionDefaultChannelGroup: 'Organic Social', sessionSource: name, sessions, addToCarts: '1', checkouts: '0', ecommercePurchases: '0' })
  const sources = report([source('ig', '3'), source('google', '4'), source('l.instagram.com', '7')])

  it('adds up the names one place goes by, and sorts days', () => {
    const traffic = readTraffic({ totals, daily, sources })
    expect(traffic.sources.map((row) => [row.label, row.visits, row.carts])).toEqual([['Instagram', 10, 2], ['Google', 4, 1]])
    expect(traffic.days.map((row) => row.day)).toEqual(['2026-12-27', '2026-12-28'])
    expect(traffic).toMatchObject({ visitors: 10, visits: 14, steps: [], items: [], thresholded: false })
  })

  it('keeps steps in order, with none for a step nobody reached', () => {
    const events = report([{ eventName: 'add_to_cart', activeUsers: '2' }, { eventName: 'page_view', activeUsers: '10' }], true)
    const items = report([
      { itemName: 'Sample Case', itemsViewed: '3', itemsAddedToCart: '1' },
      { itemName: 'sample case ', itemsViewed: '2', itemsAddedToCart: '0' },
      { itemName: '(not set)', itemsViewed: '9', itemsAddedToCart: '9' },
    ])
    const traffic = readTraffic({ totals, daily, sources, events, items })
    expect(traffic.steps.map((step) => step.people)).toEqual([10, 0, 2, 0, 0])
    expect(traffic.items).toEqual([{ name: 'Sample Case', views: 5, carts: 1 }])
    expect(traffic.thresholded).toBe(true)
  })
})

describe('labels', () => {
  it.each([['/', 'Home page'], ['/product/clear-case', 'Clear Case'], ['/product/Clear-Case/', 'Clear Case'], ['/category/leather', 'Category: Leather'], ['/pages/terms', '/pages/terms'], ['(not set)', 'Unknown page'], ['', 'Unknown page']])('page %s is %s', (path, label) => expect(pageLabel(path)).toBe(label))
  it.each([['Kathmandu', 'Kathmandu'], ['(not set)', 'City unknown'], ['', 'City unknown']])('city %s is %s', (city, label) => expect(cityLabel(city)).toBe(label))

  it('adds up pages and devices under one name', () => {
    const row = (over: ReportRow): ReportRow => ({ sessions: '2', addToCarts: '1', checkouts: '0', ecommercePurchases: '0', ...over })
    const traffic = readTraffic({ pages: report([row({ landingPage: '/product/clear-case' }), row({ landingPage: '/product/clear-case/' })]), devices: report([row({ deviceCategory: 'mobile' }), row({ deviceCategory: 'smart tv' })]) })
    expect(traffic.pages).toEqual([{ label: 'Clear Case', visits: 4, carts: 2, checkouts: 0, orders: 0 }])
    expect(traffic.devices.map((device) => device.label)).toEqual(['Other', 'Phone'])
  })
})

describe('trend', () => {
  it('fills days with no visits and counts orders on their day', () => {
    const { unit, points } = trend([{ day: '2026-12-25', visits: 4 }, { day: '2026-12-27', visits: 6 }], ['2026-12-27', '2026-12-01'], { start: '2015-08-14', end: '2026-12-28' })
    expect(unit).toBe('day')
    expect(points).toEqual([
      { start: '2026-12-25', visits: 4, orders: 0 },
      { start: '2026-12-26', visits: 0, orders: 0 },
      { start: '2026-12-27', visits: 6, orders: 1 },
      { start: '2026-12-28', visits: 0, orders: 0 },
    ])
  })

  it('groups longer ranges by weeks from Monday', () => {
    const { unit, points } = trend([{ day: '2026-10-01', visits: 1 }, { day: '2026-10-04', visits: 2 }, { day: '2026-10-05', visits: 5 }], [], { start: '2026-10-01', end: '2026-12-28' })
    expect(unit).toBe('week')
    expect(points.slice(0, 2)).toEqual([{ start: '2026-09-28', visits: 3, orders: 0 }, { start: '2026-10-05', visits: 5, orders: 0 }])
    expect(points.at(-1)!.start).toBe('2026-12-28')
  })

  it('has no points without visits', () => {
    expect(trend([], ['2026-12-27'], { start: '2026-12-01', end: '2026-12-28' }).points).toEqual([])
  })
})

const range = { start: '2026-12-27', end: '2026-12-31' }

describe('websiteOrderDays', () => {
  it('counts website orders that count as revenue, in the range', () => {
    const order = (over: Partial<OrderFact>) => ({ channel: 'website', is_revenue: true, order_day: '2026-12-28', ...over }) as OrderFact
    expect(websiteOrderDays([order({}), order({ channel: 'staff' }), order({ is_revenue: false }), order({ order_day: '2026-12-26' }), order({ order_day: null })], range)).toEqual(['2026-12-28'])
  })
})

describe('caseRows', () => {
  const line = (over: Partial<LineFact>) => ({ product_name: 'Sample Case', is_revenue: true, order_day: '2026-12-28', qty: 1, ...over }) as LineFact
  const variant = (product_name: string, stock: number) => ({ product_name, stock }) as RestockRow

  it('puts sales and stock beside views, matched by name whatever the capitals', () => {
    const rows = caseRows(
      [{ name: 'Quiet Case', views: 1, carts: 0 }, { name: 'Sample Case', views: 8, carts: 2 }, { name: 'Renamed Case', views: 3, carts: 0 }],
      [line({ product_name: 'SAMPLE case', qty: 2 }), line({ is_revenue: false }), line({ order_day: '2026-12-01' })],
      [variant('Sample Case', 4), variant('sample case', -1), variant('Quiet Case', 0)],
      range
    )
    expect(rows).toEqual([
      { name: 'Sample Case', views: 8, carts: 2, sold: 2, stock: 4, optionsIn: 1, options: 2 },
      { name: 'Renamed Case', views: 3, carts: 0, sold: 0, stock: null, optionsIn: 0, options: 0 },
      { name: 'Quiet Case', views: 1, carts: 0, sold: 0, stock: 0, optionsIn: 0, options: 1 },
    ])
  })
})

describe('cartPicks', () => {
  const variant = (product_id: string, product_name: string, variant_id: string, option_name: string | null, stock: number) => ({ product_id, product_name, variant_id, option_name, stock }) as RestockRow
  const stock = [
    variant('p1', 'Clear Case', 'v1', 'Navy blue/iPhone 15 Pro', 2),
    variant('p1', 'Clear Case', 'v2', 'Navy Blue /iPhone 13/14', -1),
    variant('p2', 'Plain Case', 'v3', 'White/iPhone 14', 5),
    variant('p3', 'Strap', 'v4', null, 0),
  ]

  it('reads the phone, colour and exact case from the option id', () => {
    const picks = cartPicks([{ itemId: 'p1_v1', carts: 3 }, { itemId: 'p1_v2', carts: 2 }], stock)
    // iPhone 14 also counts the stock of a case nobody added.
    expect(picks.phones).toEqual([{ label: 'iPhone 15 Pro', carts: 3, stock: 2 }, { label: 'iPhone 13', carts: 2, stock: 0 }, { label: 'iPhone 14', carts: 2, stock: 5 }])
    expect(picks.colours).toEqual([{ label: 'Navy Blue', carts: 5, stock: 2 }])
    expect(picks.options.map((row) => row.label)).toEqual(['Clear Case, Navy blue, iPhone 15 Pro', 'Clear Case, Navy Blue, iPhone 13/14'])
    expect(picks.unknown).toBe(0)
  })

  it('takes a product with one option, and counts the rest as unknown', () => {
    const picks = cartPicks([{ itemId: 'p3', carts: 1 }, { itemId: 'p1', carts: 2 }, { itemId: 'p1_gone', carts: 4 }, { itemId: '(not set)', carts: 1 }], stock)
    expect(picks).toEqual({ phones: [], colours: [], options: [{ label: 'Strap', carts: 1, stock: 0 }], unknown: 7 })
  })
})
