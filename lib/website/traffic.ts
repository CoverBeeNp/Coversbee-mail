import { DAILY_TREND_MAX_DAYS } from '@/lib/ads/adInsights'
import { normalizeKey } from '@/lib/analytics/nameGrouping'
import type { LineFact, OrderFact } from '@/lib/reports/cachedReports'
import { designName, phonesOf } from '@/lib/restock/phones'
import { splitOption, type RestockRow } from '@/lib/restock/restock'
import type { Report, ReportRequest, ReportRow } from './googleAnalytics'

// The day the shop's tag began sending views of a case, carts, checkouts and
// purchases to Google Analytics. Visits go back further.
export const SHOP_EVENTS_FROM = '2026-12-27'

// Google's own earliest date for a report.
const EARLIEST = '2015-08-14'

const STEPS = [
  { event: 'page_view', label: 'Visited' },
  { event: 'view_item', label: 'Opened a case' },
  { event: 'add_to_cart', label: 'Added to cart' },
  { event: 'begin_checkout', label: 'Started checkout' },
  { event: 'purchase', label: 'Ordered' },
] as const

export type Range = { start: string; end: string }

export function isDay(value: string | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const at = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(at.getTime()) && at.toISOString().slice(0, 10) === value
}

// The dates to ask Google for, or null when they hold no days up to today.
export function trafficRange(from: string | undefined, to: string | undefined, today: string): Range | null {
  const start = from && from > EARLIEST ? from : EARLIEST
  const end = to && to < today ? to : today
  return start <= end ? { start, end } : null
}

// The part of a range in which carts and views of a case were counted.
export function shopEventRange(range: Range): Range | null {
  const start = range.start > SHOP_EVENTS_FROM ? range.start : SHOP_EVENTS_FROM
  return start <= range.end ? { start, end: range.end } : null
}

// Customers are in Nepal, and many visits from elsewhere look like bots, so
// every report but one asks for visits from Nepal alone.
const NEPAL = 'NP'
const only = (fieldName: string, ...values: string[]) => ({ filter: { fieldName, inListFilter: { values } } })
const FROM_NEPAL = only('countryId', NEPAL)

const names = (...list: string[]) => list.map((name) => ({ name }))

type ReportName = 'totals' | 'daily' | 'sources' | 'pages' | 'cities' | 'devices' | 'countries' | 'events' | 'items' | 'cartOptions'
export type TrafficRequests = Partial<Record<ReportName, ReportRequest>>
export type TrafficReports = Partial<Record<ReportName, Report>>

export function trafficRequests(range: Range): TrafficRequests {
  const dates = (r: Range) => [{ startDate: r.start, endDate: r.end }]
  const visits = (...dimensions: string[]): ReportRequest => ({
    dateRanges: dates(range),
    dimensions: names(...dimensions),
    metrics: names('sessions', 'addToCarts', 'checkouts', 'ecommercePurchases'),
    dimensionFilter: FROM_NEPAL,
    limit: '1000',
  })
  const requests: TrafficRequests = {
    totals: { dateRanges: dates(range), metrics: names('activeUsers', 'sessions'), dimensionFilter: FROM_NEPAL },
    daily: { dateRanges: dates(range), dimensions: names('date'), metrics: names('sessions'), dimensionFilter: FROM_NEPAL, limit: '10000' },
    sources: visits('sessionDefaultChannelGroup', 'sessionSource'),
    pages: visits('landingPage'),
    cities: visits('city'),
    devices: visits('deviceCategory'),
    countries: { dateRanges: dates(range), dimensions: names('countryId'), metrics: names('sessions'), limit: '1000' },
  }
  const events = shopEventRange(range)
  if (!events) return requests
  return {
    ...requests,
    events: {
      dateRanges: dates(events),
      dimensions: names('eventName'),
      metrics: names('activeUsers'),
      dimensionFilter: { andGroup: { expressions: [FROM_NEPAL, only('eventName', ...STEPS.map((step) => step.event))] } },
    },
    items: { dateRanges: dates(events), dimensions: names('itemName'), metrics: names('itemsViewed', 'itemsAddedToCart'), dimensionFilter: FROM_NEPAL, limit: '1000' },
    cartOptions: { dateRanges: dates(events), dimensions: names('itemId'), metrics: names('itemsAddedToCart'), dimensionFilter: FROM_NEPAL, limit: '10000' },
  }
}

const num = (row: ReportRow | undefined, name: string) => Number(row?.[name] ?? 0) || 0

// Visits from one place, to one page or in one city, and what came of them.
export type VisitRow = { label: string; visits: number; carts: number; checkouts: number; orders: number }
export type StepRow = { label: string; people: number }
export type ItemRow = { name: string; views: number; carts: number }

export type Traffic = {
  visitors: number
  visits: number
  // Visits from other countries, or from a place Google couldn't tell. In no
  // other figure here.
  elsewhere: number
  days: { day: string; visits: number }[]
  sources: VisitRow[]
  pages: VisitRow[]
  cities: VisitRow[]
  devices: VisitRow[]
  // Empty for dates before the shop sent them.
  steps: StepRow[]
  items: ItemRow[]
  // Units added to cart by the shop's id for the exact option.
  cartOptions: { itemId: string; carts: number }[]
  timeZone: string | null
  thresholded: boolean
}

const SOURCES: [RegExp, string][] = [
  [/^ig$|instagram/, 'Instagram'],
  [/^fb$|facebook|^meta$/, 'Facebook'],
  [/tiktok/, 'TikTok'],
  [/google/, 'Google'],
  [/bing|yahoo|duckduckgo/, 'Other search engines'],
  [/chatgpt|openai|claude|perplexity|gemini/, 'AI assistants'],
  [/\(direct\)/, 'Direct or unknown'],
]

// The same place reaches Google under several names (ig, l.instagram.com), and
// staff care which place it was. Paid visits stay apart.
export function sourceLabel(channel: string, source: string): string {
  const text = source.toLowerCase().trim()
  if (!text || text === '(not set)') return 'Direct or unknown'
  const known = SOURCES.find(([pattern]) => pattern.test(text))?.[1]
  return `${known ?? source}${/^paid/i.test(channel) ? ' ads' : ''}`
}

// '/product/clear-case' becomes 'Clear Case'.
export function pageLabel(path: string): string {
  const clean = path.trim().toLowerCase().replace(/\/+$/, '')
  if (path.trim() === '/') return 'Home page'
  if (!clean || clean === '(not set)') return 'Unknown page'
  const [, kind, slug] = clean.match(/^\/(product|category)\/([^/]+)$/) ?? []
  if (!slug) return clean
  const title = slug.split('-').filter(Boolean).map((word) => word[0].toUpperCase() + word.slice(1)).join(' ')
  return kind === 'category' ? `Category: ${title}` : title
}

export function cityLabel(city: string): string {
  return city && city !== '(not set)' ? city : 'City unknown'
}

const DEVICES: Record<string, string> = { mobile: 'Phone', desktop: 'Computer', tablet: 'Tablet' }

function visitRows(report: Report | undefined, label: (row: ReportRow) => string): VisitRow[] {
  const byLabel = new Map<string, VisitRow>()
  for (const row of report?.rows ?? []) {
    const name = label(row)
    const sum = byLabel.get(name) ?? { label: name, visits: 0, carts: 0, checkouts: 0, orders: 0 }
    sum.visits += num(row, 'sessions')
    sum.carts += num(row, 'addToCarts')
    sum.checkouts += num(row, 'checkouts')
    sum.orders += num(row, 'ecommercePurchases')
    byLabel.set(name, sum)
  }
  return [...byLabel.values()].sort((a, b) => b.visits - a.visits || a.label.localeCompare(b.label))
}

function itemRows(rows: ReportRow[]): ItemRow[] {
  const byName = new Map<string, ItemRow>()
  for (const row of rows) {
    const name = row.itemName.trim()
    if (!name || name === '(not set)') continue
    const sum = byName.get(normalizeKey(name)) ?? { name, views: 0, carts: 0 }
    sum.views += num(row, 'itemsViewed')
    sum.carts += num(row, 'itemsAddedToCart')
    byName.set(normalizeKey(name), sum)
  }
  return [...byName.values()]
}

export function readTraffic(reports: TrafficReports): Traffic {
  const { totals, daily, events, items, cartOptions } = reports
  const people = new Map((events?.rows ?? []).map((row) => [row.eventName, num(row, 'activeUsers')]))
  return {
    visitors: num(totals?.rows[0], 'activeUsers'),
    visits: num(totals?.rows[0], 'sessions'),
    elsewhere: (reports.countries?.rows ?? []).filter((row) => row.countryId !== NEPAL).reduce((sum, row) => sum + num(row, 'sessions'), 0),
    days: (daily?.rows ?? [])
      .filter((row) => /^\d{8}$/.test(row.date))
      .map((row) => ({ day: `${row.date.slice(0, 4)}-${row.date.slice(4, 6)}-${row.date.slice(6)}`, visits: num(row, 'sessions') }))
      .sort((a, b) => a.day.localeCompare(b.day)),
    sources: visitRows(reports.sources, (row) => sourceLabel(row.sessionDefaultChannelGroup, row.sessionSource)),
    pages: visitRows(reports.pages, (row) => pageLabel(row.landingPage)),
    cities: visitRows(reports.cities, (row) => cityLabel(row.city)),
    devices: visitRows(reports.devices, (row) => DEVICES[row.deviceCategory] ?? 'Other'),
    steps: events ? STEPS.map((step) => ({ label: step.label, people: people.get(step.event) ?? 0 })) : [],
    items: items ? itemRows(items.rows) : [],
    cartOptions: (cartOptions?.rows ?? []).map((row) => ({ itemId: row.itemId, carts: num(row, 'itemsAddedToCart') })).filter((row) => row.carts > 0),
    timeZone: totals?.timeZone ?? null,
    thresholded: Object.values(reports).some((report) => report.thresholded),
  }
}

const within = (day: string | null, range: Range) => day !== null && day >= range.start && day <= range.end

// Website orders come from Blanxer, which has every one of them. Google misses
// visitors who block it. Cancelled and returned orders don't count.
export function websiteOrderDays(orders: OrderFact[], range: Range): string[] {
  return orders.filter((order) => order.channel === 'website' && order.is_revenue && within(order.order_day, range)).map((order) => order.order_day!)
}

export type TrendPoint = { start: string; visits: number; orders: number }

function addDays(day: string, count: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + count * 86_400_000).toISOString().slice(0, 10)
}

// Monday of the day's week.
function weekStart(day: string): string {
  return addDays(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7))
}

// Visits and website orders by day, or by week for longer ranges, starting at
// the first day with a visit. Google leaves out days with none, so they are
// filled in.
export function trend(days: { day: string; visits: number }[], orderDays: string[], range: Range): { unit: 'day' | 'week'; points: TrendPoint[] } {
  const first = days[0]?.day
  if (!first) return { unit: 'day', points: [] }
  const length = (Date.parse(range.end) - Date.parse(first)) / 86_400_000 + 1
  const unit = length <= DAILY_TREND_MAX_DAYS ? 'day' : 'week'
  const key = (day: string) => (unit === 'week' ? weekStart(day) : day)
  const points = new Map<string, TrendPoint>()
  for (let at = key(first); at <= range.end; at = addDays(at, unit === 'week' ? 7 : 1)) points.set(at, { start: at, visits: 0, orders: 0 })
  for (const { day, visits } of days) {
    const point = points.get(key(day))
    if (point) point.visits += visits
  }
  for (const day of orderDays) {
    const point = day >= first ? points.get(key(day)) : undefined
    if (point) point.orders += 1
  }
  return { unit, points: [...points.values()] }
}

export type CaseRow = ItemRow & {
  // Units sold in the same days, on the website and through staff.
  sold: number
  // Null when Blanxer no longer lists a case by this name.
  stock: number | null
  optionsIn: number
  options: number
}

// Cases people opened, beside what sold anywhere and what is left now. Matched
// by name: the shop, Blanxer's stock and its orders share the product's name.
export function caseRows(items: ItemRow[], lines: LineFact[], stock: RestockRow[], range: Range): CaseRow[] {
  const sold = new Map<string, number>()
  for (const line of lines) {
    if (!line.product_name || !line.is_revenue || !within(line.order_day, range)) continue
    const key = normalizeKey(line.product_name)
    sold.set(key, (sold.get(key) ?? 0) + Number(line.qty ?? 0))
  }
  const left = new Map<string, { stock: number; optionsIn: number; options: number }>()
  for (const row of stock) {
    if (!row.product_name) continue
    const key = normalizeKey(row.product_name)
    const sum = left.get(key) ?? { stock: 0, optionsIn: 0, options: 0 }
    // Negative stock in Blanxer means none.
    sum.stock += Math.max(0, row.stock)
    sum.options += 1
    if (row.stock > 0) sum.optionsIn += 1
    left.set(key, sum)
  }
  return items
    .map((item) => {
      const key = normalizeKey(item.name)
      const have = left.get(key)
      return { ...item, sold: sold.get(key) ?? 0, stock: have?.stock ?? null, optionsIn: have?.optionsIn ?? 0, options: have?.options ?? 0 }
    })
    .sort((a, b) => b.views - a.views || b.carts - a.carts || a.name.localeCompare(b.name))
}

export type PickRow = { label: string; carts: number; stock: number }
export type CartPicks = { phones: PickRow[]; colours: PickRow[]; options: PickRow[]; unknown: number }

// Which phone, colour and exact case people put in the cart. The shop sends
// "product_option" ids, the same ones Blanxer's stock uses. Stock is what
// is left across everything under that name, not only what was picked.
export function cartPicks(carts: { itemId: string; carts: number }[], stock: RestockRow[]): CartPicks {
  const read = stock.map((row) => {
    const { colour, model } = splitOption(row.option_name)
    // A case that fits several phones counts under each.
    return { row, phones: phonesOf(model), colour: colour && titleCase(colour), option: [designName(row.product_name), colour, model].filter(Boolean).join(', ') }
  })
  const byVariant = new Map(read.map((entry) => [entry.row.variant_id, entry]))
  const byProduct = new Map<string, typeof read>()
  for (const entry of read) byProduct.set(entry.row.product_id, [...(byProduct.get(entry.row.product_id) ?? []), entry])

  let unknown = 0
  const picked: { entry: (typeof read)[number]; carts: number }[] = []
  for (const { itemId, carts: count } of carts) {
    const [product, variant] = itemId.split('_')
    const only = byProduct.get(product)
    const entry = variant ? byVariant.get(variant) : only?.length === 1 ? only[0] : undefined
    if (entry) picked.push({ entry, carts: count })
    else unknown += count
  }

  const rank = (labels: (entry: (typeof read)[number]) => string[]): PickRow[] => {
    const rows = new Map<string, PickRow>()
    for (const { entry, carts: count } of picked) {
      for (const label of labels(entry)) {
        const sum = rows.get(label) ?? { label, carts: 0, stock: 0 }
        sum.carts += count
        rows.set(label, sum)
      }
    }
    for (const entry of read) {
      for (const label of labels(entry)) {
        const sum = rows.get(label)
        if (sum) sum.stock += Math.max(0, entry.row.stock)
      }
    }
    return [...rows.values()].sort((a, b) => b.carts - a.carts || a.label.localeCompare(b.label))
  }
  return { phones: rank((entry) => entry.phones), colours: rank((entry) => (entry.colour ? [entry.colour] : [])), options: rank((entry) => [entry.option]), unknown }
}

// Colours are typed by hand, so "navy blue" and "Navy Blue " are one.
function titleCase(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, ' ').replace(/(^|\s)\S/g, (letter) => letter.toUpperCase())
}
