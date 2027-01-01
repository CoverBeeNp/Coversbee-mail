import { randomInt } from 'node:crypto'
import { NEPAL_OFFSET_MS, nepalMidnight } from '@/lib/nepalTime'
import { designName, newestFirst, phonesOf } from '@/lib/restock/phones'

// What the order emails offer. Percentages, products and time limits are all
// set here.
export const CASE_PERCENT = 20
export const CASE_DAYS = 14
export const CASE_DESIGNS = ['Ice Case', 'Shield Case']
// Most cases one code covers, in one order.
export const CASES_PER_CODE = 2
// What a customer could get wrong about a design, shown under it.
const CASE_NOTES: Record<string, string> = {
  'Ice Case': "Price is for the case only. Lip gloss isn't included, but you can add it at a discounted price: ask us on Instagram.",
}
export const ACCESSORY_PERCENT = 5
export const ACCESSORIES = ['Sucker Pro', 'Lens Guard', 'Silicone Phone Wallet With Stand']

// The come-back email: any case bought together with this accessory.
export const COMBO_PERCENT = 10
export const COMBO_DAYS = 14
export const COMBO_ACCESSORY = 'Sucker Pro'
// A design counts as new for this long after it was first listed in Blanxer.
export const NEW_CASE_DAYS = 90
export const COMBO_CASES_SHOWN = 3
// Days a customer has to tell us an item arrived damaged.
export const DAMAGE_DAYS = 3

// After this hour "before midnight" leaves too little time, so it means tomorrow's.
const LATE_HOUR = 21

export type OfferTemplate = 'received' | 'delivered' | 'eight_weeks'
export const OFFER_TEMPLATES: OfferTemplate[] = ['received', 'delivered', 'eight_weeks']
export type StockRow = { product_name: string | null; option_name: string | null; price: number | null; stock: number }
export type ProductPage = { name: string; slug: string | null; image: string | null }
// onSale is false for drafts and for listings since removed from the store.
export type ListedProduct = ProductPage & { listedAt: string | null; onSale: boolean; categories: string[] }
export type OfferItem = {
  name: string
  price: number
  offerPrice: number
  colours: string[]
  // The customer's phone, or null when it doesn't depend on the phone or none is in stock for it.
  phone: string | null
  // Phones it is in stock for, when it isn't in stock for the customer's.
  otherPhones: string[]
  slug: string | null
  image: string | null
  note: string | null
}

// No letters or digits that look alike, since staff read codes off screenshots.
const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'

export function makeCode(): string {
  return `BEE-${Array.from({ length: 6 }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join('')}`
}

export function offerPrice(price: number, percent: number): number {
  return Math.round(price * (1 - percent / 100))
}

// The end of an offer, always a midnight in Nepal, so the last day named in the
// email counts in full: 14 days on for a code, the next midnight for an accessory.
export function offerEnds(template: OfferTemplate, now: Date): Date {
  if (template === 'delivered') return nepalMidnight(now, CASE_DAYS + 1)
  if (template === 'eight_weeks') return nepalMidnight(now, COMBO_DAYS + 1)
  const hour = new Date(now.getTime() + NEPAL_OFFSET_MS).getUTCHours()
  return nepalMidnight(now, hour >= LATE_HOUR ? 2 : 1)
}

export type SoldLine = { name: string; unitPrice: number }

// Designs most customers have lately paid less than the website price for,
// because of a sale. Staff are told, since a sale can be cheaper than the code.
export function soldBelowPrice(names: string[], rows: StockRow[], sold: SoldLine[]): string[] {
  return names.filter((name) => {
    const paid = sold.filter((line) => designName(line.name) === name && line.unitPrice > 0).map((line) => line.unitPrice).sort((a, b) => a - b)
    const prices = rows.filter((row) => designName(row.product_name) === name && row.price).map((row) => Number(row.price))
    if (paid.length === 0 || prices.length === 0) return false
    return paid[Math.floor((paid.length - 1) / 2)] < Math.min(...prices)
  })
}

const isPhone = (name: string) => /^(iPhone|Samsung) /.test(name)

export function orderPhones(items: { variant: string | null }[]): string[] {
  return [...new Set(items.flatMap((item) => phonesOf(item.variant)).filter(isPhone))]
}

// Which of `names` can be offered from stock, for the customer's phone where possible.
export function offerItems(names: string[], percent: number, rows: StockRow[], pages: ProductPage[], phones: string[]): OfferItem[] {
  return names.flatMap((name): OfferItem[] => {
    const inStock = rows
      .filter((row) => designName(row.product_name) === name && row.stock > 0 && row.price)
      .map((row) => {
        const option = row.option_name ?? ''
        const slash = option.indexOf('/')
        const colour = slash === -1 ? option : option.slice(0, slash)
        return { colour: colour.trim(), fits: slash === -1 ? [] : phonesOf(option.slice(slash + 1)).filter(isPhone), price: Number(row.price) }
      })
    if (inStock.length === 0) return []
    const anyPhone = inStock.every((row) => row.fits.length === 0)
    const phone = phones.find((p) => inStock.some((row) => row.fits.includes(p))) ?? null
    const matching = anyPhone ? inStock : inStock.filter((row) => phone !== null && row.fits.includes(phone))
    const price = Math.max(...(matching.length > 0 ? matching : inStock).map((row) => row.price))
    const page = pages.find((p) => designName(p.name) === name)
    return [{
      name,
      price,
      offerPrice: offerPrice(price, percent),
      colours: [...new Set(matching.map((row) => row.colour).filter(Boolean))],
      phone,
      otherPhones: anyPhone || phone ? [] : [...new Set(inStock.flatMap((row) => row.fits))].map((p) => ({ phone: p })).sort(newestFirst).map((p) => p.phone),
      slug: page?.slug ?? null,
      image: page?.image ?? null,
      note: CASE_NOTES[name] ?? null,
    }]
  })
}

// The accessories worth showing: only those that suit the customer's phone,
// and not ones already in the order.
export function accessoryItems(rows: StockRow[], pages: ProductPage[], items: { name: string; variant: string | null }[]): OfferItem[] {
  const bought = new Set(items.map((item) => designName(item.name)))
  return offerItems(ACCESSORIES.filter((name) => !bought.has(name)), ACCESSORY_PERCENT, rows, pages, orderPhones(items)).filter((item) => item.otherPhones.length === 0)
}

export type Combo = { items: OfferItem[]; isNew: boolean; accessory: OfferItem | null }

// Cases to show with the accessory, each at the price of the two together. All
// are in stock for the customer's phone: the new ones, or the latest when none
// of the new ones fit it. Empty when nothing fits, or without the accessory in
// stock. With no phone on record, any phone will do. A design relisted in Blanxer keeps its first date, so it isn't new again.
export function comboCases(products: ListedProduct[], rows: StockRow[], items: { name: string; variant: string | null }[], phones: string[], now: Date): Combo {
  const accessory = offerItems([COMBO_ACCESSORY], 0, rows, products.filter((product) => product.onSale), [])[0]
  if (!accessory) return { items: [], isNew: false, accessory: null }
  const isAccessory = (product: ListedProduct) => ACCESSORIES.includes(designName(product.name))
  const accessoryCategories = new Set(products.filter(isAccessory).flatMap((product) => product.categories))
  const cases = products.filter((product) => product.onSale && !isAccessory(product) && !product.categories.some((id) => accessoryCategories.has(id)))

  const listed = new Map<string, number>()
  for (const { name, listedAt } of products) {
    const at = listedAt ? Date.parse(listedAt) : NaN
    // With no date there is nothing to call new.
    listed.set(designName(name), Math.min(listed.get(designName(name)) ?? Infinity, Number.isNaN(at) ? 0 : at))
  }
  const bought = new Set(items.map((item) => designName(item.name)))
  const names = [...new Set(cases.map((product) => designName(product.name)))].filter((name) => !bought.has(name)).sort((a, b) => listed.get(b)! - listed.get(a)!)
  const inStock = offerItems(names, 0, rows, cases, phones).filter((item) => phones.length === 0 || item.phone !== null)
  const fresh = inStock.filter((item) => listed.get(item.name)! >= now.getTime() - NEW_CASE_DAYS * 24 * 60 * 60 * 1000)
  const shown = (fresh.length > 0 ? fresh : inStock).slice(0, COMBO_CASES_SHOWN)
  return {
    isNew: fresh.length > 0,
    accessory,
    items: shown.map((item) => ({ ...item, price: item.price + accessory.price, offerPrice: offerPrice(item.price + accessory.price, COMBO_PERCENT), note: null })),
  }
}

// What a code is for, as staff read it on Discount codes.
export function codeCovers(template: string): string {
  return template === 'eight_weeks' ? `${COMBO_PERCENT}% off a case with a ${COMBO_ACCESSORY}` : `${CASE_PERCENT}% off ${CASE_DESIGNS.join(' or ')}`
}

// A code goes with its order: once that is returned or cancelled, so is the code.
export function isCodeCancelled(blanxerStatus: string | null | undefined): boolean {
  return blanxerStatus === 'Returned' || blanxerStatus === 'Cancelled'
}
