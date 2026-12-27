// Stock on hand that has stopped selling: what it is, and the money in it.

import type { LineFact } from '@/lib/reports/cachedReports'
import { toCsv } from '@/lib/csv'
import { designName, phonesOf, NO_PHONE } from './phones'
import { splitOption, type RestockRow } from './restock'

// Matches the 90-day sales count in the restock_suggestions view.
export const SLOW_AFTER_DAYS = 90
export const LONG_SLOW_AFTER_DAYS = 180

// recent: last sold 90 to 180 days ago. long: longer ago. none: no sale on record.
export type SlowAge = 'recent' | 'long' | 'none'

export type SlowStyle = {
  id: string
  design: string
  colour: string | null
  model: string | null
  phones: string[]
  units: number
  price: number | null
  // Null when Blanxer has no cost for it.
  cost: number | null
  lastSale: string | null
  age: SlowAge
}

type SoldLine = Pick<LineFact, 'product_name' | 'color' | 'variant' | 'order_day' | 'is_revenue'>

// One key per phone the case fits, so "iPhone 17 Pro" and the "iPhone 17/18 Pro"
// listing that replaced it meet.
function nameKeys(design: string | null, colour: string | null, model: string | null): string[] {
  const plain = (text: string | null) => (text ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')
  const phones = phonesOf(model)
  return (phones.length > 0 ? phones : ['']).map((phone) => [plain(design), plain(colour), plain(phone)].join('|'))
}

// The last sale of each design, colour and phone by name. Older sales sit
// under listings since replaced in Blanxer, so their variant ids match nothing.
export function lastSaleByName(lines: SoldLine[]): Map<string, string> {
  const last = new Map<string, string>()
  for (const line of lines) {
    if (!line.is_revenue || !line.order_day) continue
    for (const key of nameKeys(line.product_name, line.color, line.variant)) {
      if (line.order_day > (last.get(key) ?? '')) last.set(key, line.order_day)
    }
  }
  return last
}

function daysBefore(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) - days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
}

// Styles in stock with no sale in SLOW_AFTER_DAYS, most money first. Products
// listed more recently than that haven't had the chance, so they are left out.
export function slowStyles(rows: RestockRow[], soldByName: Map<string, string>, today: string): SlowStyle[] {
  const slowSince = daysBefore(today, SLOW_AFTER_DAYS)
  const longSince = daysBefore(today, LONG_SLOW_AFTER_DAYS)
  const styles: SlowStyle[] = []
  for (const row of rows) {
    if (row.stock <= 0 || row.units_90 > 0 || row.window_days < SLOW_AFTER_DAYS) continue
    const { colour, model } = splitOption(row.option_name)
    const byName = nameKeys(row.product_name, colour, model).map((key) => soldByName.get(key) ?? null)
    const lastSale = [row.last_sale_day, ...byName].filter((day): day is string => day !== null).sort().at(-1) ?? null
    if (lastSale && lastSale > slowSince) continue
    styles.push({
      id: row.variant_id,
      design: designName(row.product_name),
      colour,
      model,
      phones: phonesOf(model),
      units: row.stock,
      price: row.price,
      cost: row.cost_per_item ? row.stock * row.cost_per_item : null,
      lastSale,
      age: lastSale === null ? 'none' : lastSale > longSince ? 'recent' : 'long',
    })
  }
  return styles.sort((a, b) => (b.cost ?? 0) - (a.cost ?? 0) || b.units - a.units || a.design.localeCompare(b.design))
}

export type SlowTotal = { styles: number; units: number; cost: number; unitsWithoutCost: number }

export function slowTotal(styles: SlowStyle[]): SlowTotal {
  const total = { styles: styles.length, units: 0, cost: 0, unitsWithoutCost: 0 }
  for (const style of styles) {
    total.units += style.units
    if (style.cost === null) total.unitsWithoutCost += style.units
    else total.cost += style.cost
  }
  return total
}

// The money in slow stock by how long since it sold.
export function costByAge(styles: SlowStyle[]): Record<SlowAge, number> {
  const ages = { recent: 0, long: 0, none: 0 }
  for (const style of styles) ages[style.age] += style.cost ?? 0
  return ages
}

// What styles with both a cost and a price would bring in at full price, and
// how much could come off before they sell below cost.
export function discountRoom(styles: SlowStyle[]): { fullPrice: number; percent: number | null } {
  const known = styles.filter((s) => s.cost !== null && s.price)
  const fullPrice = known.reduce((sum, s) => sum + s.units * s.price!, 0)
  const cost = known.reduce((sum, s) => sum + s.cost!, 0)
  return { fullPrice, percent: fullPrice > cost ? (1 - cost / fullPrice) * 100 : null }
}

export type SlowGroupBy = 'design' | 'phone'

export function slowGroupNames(style: SlowStyle, by: SlowGroupBy): string[] {
  if (by === 'design') return [style.design]
  return style.phones.length > 0 ? style.phones : [NO_PHONE]
}

// Most money first. By phone, a case that fits several is under each of them,
// so never add the phones up.
export function slowGroups(styles: SlowStyle[], by: SlowGroupBy): ({ name: string; ages: Record<SlowAge, number> } & SlowTotal)[] {
  const groups = new Map<string, SlowStyle[]>()
  for (const style of styles) for (const name of slowGroupNames(style, by)) groups.set(name, [...(groups.get(name) ?? []), style])
  return [...groups.entries()]
    .map(([name, members]) => ({ name, ...slowTotal(members), ages: costByAge(members) }))
    .sort((a, b) => b.cost - a.cost || b.units - a.units || a.name.localeCompare(b.name))
}

export function slowCsv(styles: SlowStyle[]): string {
  return toCsv(
    ['Design', 'Colour', 'Phone model', 'In stock', 'Last sale', 'Selling price', 'Cost of stock'],
    styles.map((s) => [s.design, s.colour ?? '', s.model ?? '', s.units, s.lastSale ?? 'None on record', s.price ?? '', s.cost ?? ''])
  )
}
