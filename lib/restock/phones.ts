// Reads the restock list by phone: which designs and colours have run out on
// each one. Blanxer's phone names are typed by hand ("iPhone 16Promax",
// "Iphone 16 pro max"), and one case can fit several phones ("iPhone 17/18 Pro").

import { byUrgency, splitOption, type RestockRow } from './restock'

export const NO_PHONE = 'No phone given'

const SUFFIX: Record<string, string> = { promax: 'Pro Max', pro: 'Pro', plus: 'Plus', mini: 'Mini', max: 'Max', ultra: 'Ultra', fe: 'FE', e: 'e', regular: '' }
const PART = /^(s?\d+|xr|xs|x)(promax|pro|plus|mini|max|ultra|fe|e|regular)?$/

// Every phone a variant fits, named one way: "iPhone 17/18 Promax" gives
// iPhone 17 Pro Max and iPhone 18 Pro Max.
export function phonesOf(model: string | null): string[] {
  const text = (model ?? '').trim()
  if (!text) return []
  const parts = text.split('/').map((part) => part.toLowerCase().replace(/iphone|samsung|galaxy|[^a-z0-9]/g, '').match(PART))
  if (parts.some((part) => !part)) return [text.replace(/\s+/g, ' ')]
  const read = parts.map((part) => ({ number: part![1], suffix: part![2] === undefined ? null : SUFFIX[part![2]] }))
  // In "17/18 Pro" the ending covers both. In "12/12 Pro" the number repeats,
  // so the first one is the plain phone.
  const shared = read.at(-1)!.suffix
  const phones = read.map(({ number, suffix }) => {
    const repeats = read.filter((other) => other.number === number).length > 1
    const ending = suffix ?? (repeats ? '' : shared) ?? ''
    const samsung = number.startsWith('s')
    return `${samsung ? 'Samsung' : 'iPhone'} ${number.toUpperCase()}${ending && ending !== 'e' ? ' ' : ''}${ending}`
  })
  return [...new Set(phones)]
}

// sold_out: none left, and it sold in the last 90 days. low: due for
// reordering. quiet: none left and nothing sold in 90 days. never: none left
// and no sale on record, so most likely never stocked.
export type StyleState = 'sold_out' | 'low' | 'in_stock' | 'quiet' | 'never'

function styleState(row: RestockRow): StyleState {
  if (row.status === 'out') return 'sold_out'
  if (row.status === 'reorder') return 'low'
  if (row.stock > 0) return 'in_stock'
  return row.last_sale_day ? 'quiet' : 'never'
}

export type PhoneStyle = { row: RestockRow; design: string; colour: string | null; state: StyleState }

export type PhoneStock = {
  phone: string
  styles: PhoneStyle[]
  soldOut: number
  low: number
  stock: number
  units30: number
  units90: number
  orderQty: number
  orderCost: number
  orderWithoutCost: number
}

// "SIlicon" and "Silicon" are one design typed two ways.
export function designName(name: string | null): string {
  const text = name?.trim() || 'Unnamed product'
  return /^[A-Z]{2}[a-z]/.test(text) ? text[0] + text[1].toLowerCase() + text.slice(2) : text
}

// One entry per phone, most sold-out styles first. A case that fits several
// phones is under each of them, so never add the phones up.
export function stockByPhone(rows: RestockRow[]): PhoneStock[] {
  const phones = new Map<string, PhoneStock>()
  for (const row of [...rows].sort(byUrgency)) {
    const { colour, model } = splitOption(row.option_name)
    const fits = phonesOf(model)
    const style: PhoneStyle = { row, design: designName(row.product_name), colour, state: styleState(row) }
    for (const phone of fits.length > 0 ? fits : [NO_PHONE]) {
      const entry = phones.get(phone) ?? { phone, styles: [], soldOut: 0, low: 0, stock: 0, units30: 0, units90: 0, orderQty: 0, orderCost: 0, orderWithoutCost: 0 }
      phones.set(phone, entry)
      entry.styles.push(style)
      if (style.state === 'sold_out') entry.soldOut++
      if (style.state === 'low') entry.low++
      entry.stock += Math.max(0, row.stock)
      entry.units30 += row.units_30
      entry.units90 += row.units_90
      entry.orderQty += row.order_qty
      if (row.order_cost !== null) entry.orderCost += row.order_cost
      else if (row.order_qty > 0) entry.orderWithoutCost++
    }
  }
  return [...phones.values()].sort((a, b) => b.soldOut - a.soldOut || b.units90 - a.units90 || newestFirst(a, b))
}

// iPhone before Samsung, newest model first, anything unread last.
export function newestFirst(a: { phone: string }, b: { phone: string }): number {
  const rank = ({ phone }: { phone: string }) => {
    const number = phone.match(/^(iPhone|Samsung) S?(\d+|X)/)
    return number ? (number[1] === 'iPhone' ? 1000 : 0) + (number[2] === 'X' ? 10 : Number(number[2])) : -1
  }
  return rank(b) - rank(a) || a.phone.localeCompare(b.phone)
}

export type GapGrid = { designs: string[]; rows: { phone: string; cells: { soldOut: number; styles: number }[] }[]; max: number }

// How many colours of each design are sold out on each phone. The phones that
// sell most, and the designs with the most gaps.
export function gapGrid(phones: PhoneStock[], maxPhones = 14, maxDesigns = 8): GapGrid {
  const shown = phones.filter((p) => p.phone !== NO_PHONE && p.soldOut > 0).sort((a, b) => b.units90 - a.units90).slice(0, maxPhones)
  const gaps = new Map<string, number>()
  for (const { styles } of shown) for (const s of styles) if (s.state === 'sold_out') gaps.set(s.design, (gaps.get(s.design) ?? 0) + 1)
  const designs = [...gaps.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, maxDesigns).map(([design]) => design)
  const rows = shown.map(({ phone, styles }) => ({
    phone,
    cells: designs.map((design) => {
      // Colours that were never stocked aren't gaps in the range.
      const mine = styles.filter((s) => s.design === design && s.state !== 'never')
      return { soldOut: mine.filter((s) => s.state === 'sold_out').length, styles: mine.length }
    }),
  }))
  return { designs, rows, max: Math.max(0, ...rows.flatMap((row) => row.cells.map((cell) => cell.soldOut))) }
}

export type StockValue = { units: number; cost: number; unitsWithoutCost: number }

// What the stock on hand cost. Stock below zero counts as none, and units
// with no cost in Blanxer are counted apart.
export function stockValue(rows: RestockRow[]): StockValue {
  const total = { units: 0, cost: 0, unitsWithoutCost: 0 }
  for (const row of rows) {
    const units = Math.max(0, row.stock)
    total.units += units
    if (row.cost_per_item) total.cost += units * row.cost_per_item
    else total.unitsWithoutCost += units
  }
  return total
}
