import type { LineFact } from '@/lib/reports/cachedReports'
import { addDays, daysBetween } from '@/lib/nepaliCalendar'
import { designName } from '@/lib/restock/phones'

type Line = Pick<LineFact, 'order_day' | 'is_revenue' | 'product_name' | 'qty' | 'line_total' | 'line_cost'>
// profit is null when any case sold has no cost entered.
export type Sold = { units: number; profit: number | null }

function soldBetween(lines: Line[], designs: Set<string>, from: string, to: string): Sold {
  const sold = lines.filter((line) => line.is_revenue && line.order_day && line.order_day >= from && line.order_day <= to && designs.has(designName(line.product_name)))
  return {
    units: sold.reduce((sum, line) => sum + Number(line.qty ?? 0), 0),
    profit: sold.some((line) => !Number(line.line_cost)) ? null : sold.reduce((sum, line) => sum + Number(line.line_total ?? 0) - Number(line.line_cost), 0),
  }
}

// What a campaign's products sold while it ran, and in the same number of days
// just before. Null when Blanxer doesn't say which products were in it.
export function offerResult(lines: Line[], products: string[], startsOn: string, endsOn: string): { during: Sold; before: Sold } | null {
  if (products.length === 0) return null
  const designs = new Set(products.map(designName))
  const days = daysBetween(startsOn, endsOn) + 1
  return { during: soldBetween(lines, designs, startsOn, endsOn), before: soldBetween(lines, designs, addDays(startsOn, -days), addDays(startsOn, -1)) }
}
