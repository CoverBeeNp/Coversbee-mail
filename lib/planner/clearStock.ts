import { CASE_DESIGNS, CASE_PERCENT } from '@/lib/offers/offers'
import type { LineFact } from '@/lib/reports/cachedReports'
import { addDays } from '@/lib/nepaliCalendar'
import { designName, newestFirst } from '@/lib/restock/phones'
import type { RestockRow } from '@/lib/restock/restock'
import { SLOW_AFTER_DAYS, lastSaleByName, slowStyles } from '@/lib/restock/slowStock'
import type { ClearDesign } from './clearOffer'

// A design that sold this many in SLOW_AFTER_DAYS still sells, so it is left
// out whole, even the phones and colours of it that don't move.
export const STILL_SELLS = 10

type Line = Pick<LineFact, 'product_name' | 'color' | 'variant' | 'order_day' | 'is_revenue' | 'qty'>

// What to put on offer, most money stuck first: stock with no sale in
// SLOW_AFTER_DAYS, of designs that have stopped selling.
export function clearStock(rows: RestockRow[], lines: Line[], today: string): ClearDesign[] {
  const since = addDays(today, -SLOW_AFTER_DAYS)
  const sold = new Map<string, number>()
  for (const line of lines) {
    if (!line.is_revenue || !line.order_day || line.order_day <= since) continue
    const design = designName(line.product_name)
    sold.set(design, (sold.get(design) ?? 0) + Number(line.qty ?? 0))
  }
  const groups = new Map<string, ClearDesign>()
  for (const style of slowStyles(rows, lastSaleByName(lines), today)) {
    if ((sold.get(style.design) ?? 0) >= STILL_SELLS) continue
    const group = groups.get(style.design) ?? {
      design: style.design, phones: [], units: 0, cost: 0, unitsWithoutCost: 0, prices: [], lastSale: null,
      codePercent: CASE_DESIGNS.includes(style.design) ? CASE_PERCENT : null,
    }
    const cost = style.cost === null ? null : style.cost / style.units
    group.units += style.units
    if (style.cost === null) group.unitsWithoutCost += style.units
    else group.cost += style.cost
    if (style.lastSale && style.lastSale > (group.lastSale ?? '')) group.lastSale = style.lastSale
    for (const phone of style.phones) if (!group.phones.includes(phone)) group.phones.push(phone)
    if (style.price && !group.prices.some((p) => p.price === style.price && p.cost === cost)) group.prices.push({ price: style.price, cost })
    groups.set(style.design, group)
  }
  return [...groups.values()]
    .map((group) => ({ ...group, phones: group.phones.map((phone) => ({ phone })).sort(newestFirst).map((p) => p.phone) }))
    .sort((a, b) => b.cost - a.cost || b.units - a.units || a.design.localeCompare(b.design))
}
