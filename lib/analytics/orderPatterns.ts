import { normalizeKey, trackDisplayName, mostCommonDisplayName } from './nameGrouping'
import { districtOf } from '@/lib/geo/places'

function percent(part: number, whole: number): number {
  return whole === 0 ? 0 : (part / whole) * 100
}

export type OrderForPlace = { city: string | null; is_revenue: boolean | null; net_revenue: number | null }
type PlaceTotals = { orders: number; revenue: number; lost: number }
export type DistrictRow = PlaceTotals & {
  district: string
  lostPercent: number
  // The names the courier uses inside it, busiest first.
  places: { place: string; orders: number }[]
}
export type DistrictSales = {
  districts: DistrictRow[]
  orders: number
  // Places nobody has matched to a district yet.
  unplaced: { place: string; orders: number }[]
}

// Orders by the district they were delivered to, busiest first. Orders with
// no place (sales outside Blanxer) are left out.
export function districtSales(orders: OrderForPlace[]): DistrictSales {
  const districts = new Map<string | null, PlaceTotals & { places: Map<string, number> }>()
  const names = new Map<string, Map<string, number>>()
  let total = 0
  for (const order of orders) {
    const name = order.city?.trim()
    if (!name) continue
    const key = normalizeKey(name)
    trackDisplayName(names, key, name)
    const district = districtOf(name)
    const group = districts.get(district) ?? { orders: 0, revenue: 0, lost: 0, places: new Map<string, number>() }
    districts.set(district, group)
    group.places.set(key, (group.places.get(key) ?? 0) + (order.is_revenue ? 1 : 0))
    if (order.is_revenue) {
      group.orders++
      group.revenue += order.net_revenue ?? 0
      total++
    } else group.lost++
  }
  const listPlaces = (places: Map<string, number>) =>
    [...places.entries()].map(([key, count]) => ({ place: mostCommonDisplayName(names, key), orders: count })).sort((a, b) => b.orders - a.orders || a.place.localeCompare(b.place))
  return {
    districts: [...districts.entries()]
      .flatMap(([district, { places, ...sums }]) => (district === null ? [] : [{ district, ...sums, lostPercent: percent(sums.lost, sums.orders + sums.lost), places: listPlaces(places) }]))
      .sort((a, b) => b.orders - a.orders || b.revenue - a.revenue || a.district.localeCompare(b.district)),
    orders: total,
    unplaced: listPlaces(districts.get(null)?.places ?? new Map()),
  }
}

const TIME_BLOCKS = 12
export const HOURS_PER_BLOCK = 24 / TIME_BLOCKS
const NEPAL_OFFSET_MS = 345 * 60 * 1000

export type OrderTimes = {
  // counts[weekday][block], Sunday first, in Nepal time.
  counts: number[][]
  total: number
  max: number
  busiest: { weekday: number; block: number } | null
}

// When orders are entered in Blanxer. Sales outside Blanxer are left out,
// because their times are when they were recorded.
export function orderTimes(orders: { created_at: string; channel: string | null }[]): OrderTimes {
  const counts = Array.from({ length: 7 }, () => Array<number>(TIME_BLOCKS).fill(0))
  let total = 0
  for (const order of orders) {
    if (order.channel === 'manual') continue
    const local = new Date(new Date(order.created_at).getTime() + NEPAL_OFFSET_MS)
    counts[local.getUTCDay()][Math.floor(local.getUTCHours() / HOURS_PER_BLOCK)]++
    total++
  }
  const max = Math.max(...counts.flat())
  if (max === 0) return { counts, total, max, busiest: null }
  const weekday = counts.findIndex((row) => row.includes(max))
  return { counts, total, max, busiest: { weekday, block: counts[weekday].indexOf(max) } }
}

export type OrderForBasket = { order_id: string; order_day: string | null; is_revenue: boolean | null; net_revenue: number | null }
export type BasketMonth = { month: string; orders: number; averageOrder: number }
export type Basket = { months: BasketMonth[]; orders: number; averageOrder: number | null; severalPercent: number }

// Average order value, and how many orders hold more than one item.
export function basket(orders: OrderForBasket[], lines: { order_id: string; qty: number | null }[]): Basket {
  const qtyByOrder = new Map<string, number>()
  for (const line of lines) qtyByOrder.set(line.order_id, (qtyByOrder.get(line.order_id) ?? 0) + (line.qty ?? 0))
  const months = new Map<string, { orders: number; revenue: number }>()
  let several = 0
  for (const order of orders) {
    if (!order.is_revenue || !order.order_day) continue
    const key = order.order_day.slice(0, 7)
    const month = months.get(key) ?? { orders: 0, revenue: 0 }
    month.orders++
    month.revenue += order.net_revenue ?? 0
    months.set(key, month)
    if ((qtyByOrder.get(order.order_id) ?? 0) > 1) several++
  }
  const all = [...months.values()].reduce((s, m) => ({ orders: s.orders + m.orders, revenue: s.revenue + m.revenue }), { orders: 0, revenue: 0 })
  return {
    months: [...months.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, m]) => ({ month, orders: m.orders, averageOrder: m.revenue / m.orders })),
    orders: all.orders,
    averageOrder: all.orders > 0 ? all.revenue / all.orders : null,
    severalPercent: percent(several, all.orders),
  }
}
