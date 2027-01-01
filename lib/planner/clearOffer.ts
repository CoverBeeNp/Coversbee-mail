// The sums behind "Clear at this event". No server code here: the page's
// discount switch runs them in the browser.
export const DISCOUNTS = [10, 20, 30]
export const DEFAULT_DISCOUNT = 20

export type ClearDesign = {
  design: string
  phones: string[]
  units: number
  // Money in the units with a cost.
  cost: number
  unitsWithoutCost: number
  // Each price and cost pair there is, for working out an offer.
  prices: { price: number; cost: number | null }[]
  // The last day any of these units' styles sold. Null when none is on record.
  lastSale: string | null
  // Set when the order emails' code already takes this much off it.
  codePercent: number | null
}

export type Offer = {
  // Lowest and highest, the same when every one costs the same.
  now: [number, number] | null
  offer: [number, number] | null
  // What the worst one leaves after its cost, below 0 for a loss. Null when no cost is entered.
  left: number | null
  // The lowest price that loses money on none of them.
  lowest: number | null
}

const range = (values: number[]): [number, number] | null => (values.length > 0 ? [Math.min(...values), Math.max(...values)] : null)

export function offerOn(design: ClearDesign, percent: number): Offer {
  const offers = design.prices.map(({ price, cost }) => ({ price, cost, offer: Math.round(price * (1 - percent / 100)) }))
  const known = offers.filter((o): o is typeof o & { cost: number } => o.cost !== null)
  return {
    now: range(offers.map((o) => o.price)),
    offer: range(offers.map((o) => o.offer)),
    left: known.length > 0 ? Math.min(...known.map((o) => o.offer - o.cost)) : null,
    lowest: known.length > 0 ? Math.ceil(Math.max(...known.map((o) => o.cost))) : null,
  }
}
