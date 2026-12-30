// Shapes the restock_suggestions view (migration 0023) for the Restock page:
// urgency order, one summary per design, and the CSV for the supplier.
// The rules themselves (sales speed, how many to order) live in the view.

import { toCsv } from '@/lib/csv'
import { designKey } from '@/lib/ads/matchProduct'

export type RestockStatus = 'out' | 'reorder' | 'ok' | 'no_recent_sales'

export type RestockRow = {
  product_id: string
  product_name: string | null
  variant_id: string
  option_name: string | null
  variant_position: number | null
  price: number | null
  cost_per_item: number | null
  stock: number
  units_7: number
  units_30: number
  units_90: number
  last_sale_day: string | null
  // Days it could have sold in the last 90, from when the product was listed.
  window_days: number
  weekly_rate: number
  weeks_left: number | null
  order_qty: number
  order_cost: number | null
  status: RestockStatus
  trend: 'up' | 'flat' | 'down' | null
}

export type RestockSettings = { lead_weeks: number; cover_weeks: number; safety_weeks: number }

const STATUS_LABEL: Record<RestockStatus, string> = {
  out: 'Out of stock',
  reorder: 'Reorder',
  ok: 'Enough',
  no_recent_sales: 'No sales in 90 days',
}

const STATUS_RANK: Record<RestockStatus, number> = { out: 0, reorder: 1, ok: 2, no_recent_sales: 3 }

function num(value: unknown): number {
  const n = Number(value ?? 0)
  return Number.isFinite(n) ? n : 0
}

// Postgres numerics arrive as strings or numbers; this makes them numbers.
export function toRestockRow(raw: Record<string, unknown>): RestockRow {
  return {
    product_id: String(raw.product_id),
    product_name: (raw.product_name as string | null) ?? null,
    variant_id: String(raw.variant_id),
    option_name: (raw.option_name as string | null) ?? null,
    variant_position: raw.variant_position === null || raw.variant_position === undefined ? null : num(raw.variant_position),
    price: raw.price === null || raw.price === undefined ? null : num(raw.price),
    cost_per_item: raw.cost_per_item === null || raw.cost_per_item === undefined ? null : num(raw.cost_per_item),
    stock: num(raw.stock),
    units_7: num(raw.units_7),
    units_30: num(raw.units_30),
    units_90: num(raw.units_90),
    last_sale_day: raw.last_sale_day ? String(raw.last_sale_day).slice(0, 10) : null,
    window_days: num(raw.window_days),
    weekly_rate: num(raw.weekly_rate),
    weeks_left: raw.weeks_left === null || raw.weeks_left === undefined ? null : num(raw.weeks_left),
    order_qty: num(raw.order_qty),
    order_cost: raw.order_cost === null || raw.order_cost === undefined ? null : num(raw.order_cost),
    status: (raw.status as RestockStatus) ?? 'ok',
    trend: (raw.trend as RestockRow['trend']) ?? null,
  }
}

// Blanxer names a variant 'Colour/Phone model', or just one of the two.
const PHONE = /iphone|samsung|galaxy|pixel|redmi|oneplus|xiaomi|vivo|oppo|realme|^s\d/i

export function splitOption(option: string | null): { colour: string | null; model: string | null } {
  const parts = (option ?? '').split('/').map((p) => p.trim()).filter(Boolean)
  if (parts.length === 0) return { colour: null, model: null }
  if (parts.length === 1) return PHONE.test(parts[0]) ? { colour: null, model: parts[0] } : { colour: parts[0], model: null }
  if (PHONE.test(parts[0])) return { colour: null, model: parts.join('/') }
  return { colour: parts[0], model: parts.slice(1).join('/') }
}

// Profit a sold-out style would make in a week at its recent pace. Null when it
// isn't sold out, or has no price or cost in Blanxer.
export function profitLost(row: RestockRow): number | null {
  if (row.status !== 'out' || !row.price || !row.cost_per_item) return null
  return Math.max(0, row.weekly_rate * (row.price - row.cost_per_item))
}

// Most urgent first: out of stock (most profit lost), then reorder (fewest
// weeks left), then the rest; faster sellers first within each.
export function byUrgency(a: RestockRow, b: RestockRow): number {
  return (
    STATUS_RANK[a.status] - STATUS_RANK[b.status] ||
    (profitLost(b) ?? -1) - (profitLost(a) ?? -1) ||
    (a.status === 'reorder' ? (a.weeks_left ?? 0) - (b.weeks_left ?? 0) : 0) ||
    b.weekly_rate - a.weekly_rate ||
    (a.product_name ?? '').localeCompare(b.product_name ?? '') ||
    (a.variant_position ?? 0) - (b.variant_position ?? 0)
  )
}

export type DesignRestock = {
  productId: string
  name: string
  variants: number
  stock: number
  units30: number
  weeklyRate: number
  weeksLeft: number | null
  outVariants: number
  reorderVariants: number
  orderQty: number
  orderCost: number
  // Variants to order that have no cost in Blanxer, so orderCost leaves them out.
  orderWithoutCost: number
  // Conversations from boosts about this design in the last 30 days.
  adConversations: number
}

export function designSummaries(rows: RestockRow[], adConversationsByDesign: Map<string, number> = new Map()): DesignRestock[] {
  const byProduct = new Map<string, DesignRestock>()
  for (const row of rows) {
    const name = row.product_name?.trim() || 'Unnamed product'
    const d = byProduct.get(row.product_id) ?? {
      productId: row.product_id,
      name,
      variants: 0,
      stock: 0,
      units30: 0,
      weeklyRate: 0,
      weeksLeft: null,
      outVariants: 0,
      reorderVariants: 0,
      orderQty: 0,
      orderCost: 0,
      orderWithoutCost: 0,
      adConversations: adConversationsByDesign.get(designKey(name) ?? '') ?? 0,
    }
    d.variants++
    d.stock += Math.max(0, row.stock)
    d.units30 += row.units_30
    d.weeklyRate += row.weekly_rate
    if (row.status === 'out') d.outVariants++
    if (row.status === 'reorder') d.reorderVariants++
    d.orderQty += row.order_qty
    if (row.order_qty > 0) {
      if (row.order_cost === null) d.orderWithoutCost++
      else d.orderCost += row.order_cost
    }
    byProduct.set(row.product_id, d)
  }
  // Two Blanxer products can share a name (Silicon for iPhone and for
  // Samsung), so those get the phone brand most of their variants are for.
  const nameCount = new Map<string, number>()
  for (const d of byProduct.values()) nameCount.set(d.name, (nameCount.get(d.name) ?? 0) + 1)
  for (const d of byProduct.values()) {
    if ((nameCount.get(d.name) ?? 0) < 2) continue
    const brands = new Map<string, number>()
    for (const row of rows) {
      if (row.product_id !== d.productId) continue
      const brand = splitOption(row.option_name).model?.split(/\s+/)[0]
      if (brand) brands.set(brand, (brands.get(brand) ?? 0) + 1)
    }
    const top = [...brands.entries()].sort((a, b) => b[1] - a[1])[0]?.[0]
    if (top) d.name = `${d.name} (${top})`
  }

  return [...byProduct.values()]
    .map((d) => ({ ...d, weeklyRate: Math.round(d.weeklyRate * 1000) / 1000, weeksLeft: d.weeklyRate > 0 ? Math.round((d.stock / d.weeklyRate) * 10) / 10 : null }))
    .sort((a, b) => b.orderQty - a.orderQty || b.weeklyRate - a.weeklyRate || a.name.localeCompare(b.name))
}

// The order to send: every variant with something to order, most urgent first.
export function restockCsv(rows: RestockRow[]): string {
  const toOrder = rows.filter((row) => row.order_qty > 0).sort(byUrgency)
  return toCsv(
    ['Design', 'Colour', 'Phone model', 'Order', 'In stock', 'Sold in 30 days', 'Per week', 'Weeks left', 'Cost per item', 'Order cost', 'Status', 'Profit lost a week'],
    toOrder.map((row) => {
      const lost = profitLost(row)
      const { colour, model } = splitOption(row.option_name)
      return [
        row.product_name ?? '',
        colour ?? '',
        model ?? '',
        row.order_qty,
        row.stock,
        row.units_30,
        row.weekly_rate,
        row.weeks_left ?? '',
        row.cost_per_item ?? '',
        row.order_cost ?? '',
        STATUS_LABEL[row.status],
        lost === null ? '' : Math.round(lost),
      ]
    })
  )
}

// Conversations per design key over the days given, from boost results and
// each boost's design (stg_ad_results and stg_ads).
export function adConversationsByDesign(
  results: { day: string; ad_id: string; conversations: number | string | null }[],
  designs: { ad_id: string; product_name: string | null }[],
  sinceDay: string
): Map<string, number> {
  const designOf = new Map(designs.map((d) => [d.ad_id, d.product_name]))
  const totals = new Map<string, number>()
  for (const row of results) {
    if (String(row.day).slice(0, 10) < sinceDay) continue
    const product = designOf.get(row.ad_id)
    const key = product ? designKey(product) : null
    if (!key) continue
    totals.set(key, (totals.get(key) ?? 0) + num(row.conversations))
  }
  return totals
}
