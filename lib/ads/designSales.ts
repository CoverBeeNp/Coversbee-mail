import { isWithinRange } from '@/lib/analytics/dateRange'
import { designKey } from './matchProduct'

export type DesignLine = { order_day: string | null; is_revenue: boolean | null; product_name: string | null; qty: number | null }

// Units sold per design key in the dates, from every order, ads or not. Shown
// beside a design's boosts; it doesn't say the boosts sold them.
export function unitsByDesign(lines: DesignLine[], from?: string, to?: string): Map<string, number> {
  const units = new Map<string, number>()
  for (const line of lines) {
    if (!line.is_revenue || !line.product_name || !isWithinRange(line.order_day ?? '', from, to)) continue
    const key = designKey(line.product_name)
    if (key) units.set(key, (units.get(key) ?? 0) + (line.qty ?? 0))
  }
  return units
}
