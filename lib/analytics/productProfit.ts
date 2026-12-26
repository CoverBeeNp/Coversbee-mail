import { normalizeKey, trackDisplayName, mostCommonDisplayName } from './nameGrouping'

export type LineForProfit = {
  product_name: string | null
  qty: number | null
  line_total: number | null
  // Null when nobody entered the product's cost in Blanxer.
  line_cost: number | null
  is_revenue: boolean | null
}

export type ProductProfit = {
  name: string
  units: number
  revenue: number
  // Sales less product cost, over the lines whose cost is known. Null when none is.
  profit: number | null
  marginPercent: number | null
  // How much of the product's revenue the two figures above cover.
  costKnownPercent: number
  // Units in cancelled or returned orders, as a share of every unit ordered.
  lostPercent: number
}

function percent(part: number, whole: number): number {
  return whole === 0 ? 0 : (part / whole) * 100
}

export function productProfit(lines: LineForProfit[]): ProductProfit[] {
  type Totals = { units: number; revenue: number; costedRevenue: number; cost: number; lost: number }
  const products = new Map<string, Totals>()
  const names = new Map<string, Map<string, number>>()

  for (const line of lines) {
    const name = line.product_name?.trim()
    if (!name) continue
    const key = normalizeKey(name)
    trackDisplayName(names, key, name)
    const totals = products.get(key) ?? { units: 0, revenue: 0, costedRevenue: 0, cost: 0, lost: 0 }
    products.set(key, totals)
    const qty = line.qty ?? 0
    if (!line.is_revenue) {
      totals.lost += qty
      continue
    }
    const revenue = line.line_total ?? 0
    totals.units += qty
    totals.revenue += revenue
    if (line.line_cost !== null) {
      totals.costedRevenue += revenue
      totals.cost += line.line_cost
    }
  }

  return [...products.entries()]
    .filter(([, t]) => t.units > 0)
    .map(([key, t]) => ({
      name: mostCommonDisplayName(names, key),
      units: t.units,
      revenue: t.revenue,
      profit: t.costedRevenue > 0 ? t.costedRevenue - t.cost : null,
      marginPercent: t.costedRevenue > 0 ? percent(t.costedRevenue - t.cost, t.costedRevenue) : null,
      costKnownPercent: percent(t.costedRevenue, t.revenue),
      lostPercent: percent(t.lost, t.units + t.lost),
    }))
    .sort((a, b) => b.revenue - a.revenue)
}

// The share of a sale left after paying for the product, over every line with
// a known cost.
export function overallMargin(lines: LineForProfit[]): { marginPercent: number | null; costKnownPercent: number } {
  let revenue = 0
  let costed = 0
  let cost = 0
  for (const line of lines) {
    if (!line.is_revenue) continue
    revenue += line.line_total ?? 0
    if (line.line_cost === null) continue
    costed += line.line_total ?? 0
    cost += line.line_cost
  }
  return { marginPercent: costed > 0 ? percent(costed - cost, costed) : null, costKnownPercent: percent(costed, revenue) }
}
