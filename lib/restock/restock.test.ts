import { describe, expect, it } from 'vitest'
import { adConversationsByDesign, byUrgency, designSummaries, profitLost, restockCsv, splitOption, toRestockRow, type RestockRow } from './restock'

function row(values: Partial<RestockRow>): RestockRow {
  return toRestockRow({
    product_id: 'p1',
    product_name: 'Shield Case',
    variant_id: 'v',
    option_name: 'Black/iPhone 15',
    variant_position: 1,
    cost_per_item: 200,
    stock: 0,
    units_7: 0,
    units_30: 0,
    units_90: 0,
    last_sale_day: null,
    weekly_rate: 0,
    weeks_left: null,
    order_qty: 0,
    order_cost: null,
    status: 'ok',
    trend: null,
    ...values,
  })
}

describe('splitOption', () => {
  it("reads Blanxer's colour/phone names", () => {
    expect(splitOption('Old Rose/iPhone 16')).toEqual({ colour: 'Old Rose', model: 'iPhone 16' })
    expect(splitOption('White/iPhone 13/14/15')).toEqual({ colour: 'White', model: 'iPhone 13/14/15' })
    expect(splitOption('iPhone 14Pro')).toEqual({ colour: null, model: 'iPhone 14Pro' })
    expect(splitOption('Samsung S23Fe')).toEqual({ colour: null, model: 'Samsung S23Fe' })
    expect(splitOption('iPhone 14/15')).toEqual({ colour: null, model: 'iPhone 14/15' })
    expect(splitOption('Gray')).toEqual({ colour: 'Gray', model: null })
    expect(splitOption(null)).toEqual({ colour: null, model: null })
  })
})

describe('toRestockRow', () => {
  it('turns numeric strings into numbers and keeps nulls', () => {
    const r = toRestockRow({ product_id: 'p', variant_id: 'v', stock: '3', weekly_rate: '0.350', weeks_left: null, order_cost: '600.00', status: 'out' })
    expect(r).toMatchObject({ stock: 3, weekly_rate: 0.35, weeks_left: null, order_cost: 600, status: 'out' })
  })
})

describe('byUrgency', () => {
  it('puts out of stock first, then the fewest weeks left', () => {
    const rows = [
      row({ variant_id: 'ok', status: 'ok', weekly_rate: 5 }),
      row({ variant_id: 'soon', status: 'reorder', weeks_left: 1, weekly_rate: 1 }),
      row({ variant_id: 'later', status: 'reorder', weeks_left: 2.5, weekly_rate: 3 }),
      row({ variant_id: 'none', status: 'no_recent_sales' }),
      row({ variant_id: 'out-slow', status: 'out', weekly_rate: 0.2 }),
      row({ variant_id: 'out-fast', status: 'out', weekly_rate: 2 }),
    ]
    expect(rows.sort(byUrgency).map((r) => r.variant_id)).toEqual(['out-fast', 'out-slow', 'soon', 'later', 'ok', 'none'])
  })
})

describe('profitLost', () => {
  it('is the week\'s profit of a sold-out style, and unknown without a price or cost', () => {
    const out = { status: 'out' as const, weekly_rate: 0.5, price: 900 }
    expect(profitLost(row(out))).toBe(350)
    expect(profitLost(row({ ...out, price: 100 }))).toBe(0)
    for (const over of [{ status: 'reorder' as const }, { price: null }, { cost_per_item: null }, { cost_per_item: 0 }]) expect(profitLost(row({ ...out, ...over }))).toBeNull()
  })

  it('puts the sold-out style losing the most first, before a faster one that earns less', () => {
    const rows = [row({ variant_id: 'fast', status: 'out', weekly_rate: 2, price: 250 }), row({ variant_id: 'unknown', status: 'out', weekly_rate: 9 }), row({ variant_id: 'rich', status: 'out', weekly_rate: 0.5, price: 1200 })]
    expect(rows.sort(byUrgency).map((r) => r.variant_id)).toEqual(['rich', 'fast', 'unknown'])
  })
})

describe('designSummaries', () => {
  it('adds up variants per design, with the order cost and boosts', () => {
    const [shield, desert] = designSummaries(
      [
        row({ variant_id: 'a', stock: 4, units_30: 6, weekly_rate: 1.5, order_qty: 7, order_cost: 1400, status: 'reorder' }),
        row({ variant_id: 'b', stock: -2, weekly_rate: 0.5, order_qty: 3, order_cost: null, status: 'out' }),
        row({ variant_id: 'c', product_id: 'p2', product_name: 'Desert', stock: 10, weekly_rate: 0 }),
      ],
      new Map([['shield', 42]])
    )
    // Negative stock counts as none.
    expect(shield).toMatchObject({ name: 'Shield Case', variants: 2, stock: 4, units30: 6, weeklyRate: 2, weeksLeft: 2, outVariants: 1, reorderVariants: 1, orderQty: 10, orderCost: 1400, orderWithoutCost: 1, adConversations: 42 })
    expect(desert).toMatchObject({ name: 'Desert', weeksLeft: null, orderQty: 0, adConversations: 0 })
  })

  it('tells apart products that share a name by phone brand', () => {
    const names = designSummaries([
      row({ product_id: 'a', product_name: 'Silicon', option_name: 'Cream/iPhone 15' }),
      row({ product_id: 'a', product_name: 'Silicon', option_name: 'Cream/iPhone 16' }),
      row({ product_id: 'b', product_name: 'Silicon', option_name: 'Space Black/Samsung Galaxy S24 Ultra' }),
      row({ product_id: 'c', product_name: 'Desert', option_name: 'Coral/iPhone 11' }),
    ]).map((d) => d.name)
    expect(names.sort()).toEqual(['Desert', 'Silicon (Samsung)', 'Silicon (iPhone)'])
  })
})

describe('restockCsv', () => {
  it('lists only what to order, most urgent first', () => {
    const csv = restockCsv([
      row({ variant_id: 'a', option_name: 'Black/iPhone 15', stock: 1, units_30: 4, weekly_rate: 1, weeks_left: 1, order_qty: 6, order_cost: 1200, status: 'reorder' }),
      row({ variant_id: 'b', option_name: 'Sky Blue/iPhone 13', price: 800, stock: 0, weekly_rate: 0.5, weeks_left: 0, order_qty: 4, order_cost: 800, status: 'out' }),
      row({ variant_id: 'c', stock: 30, status: 'ok' }),
    ])
    expect(csv.split('\r\n')).toEqual([
      'Design,Colour,Phone model,Order,In stock,Sold in 30 days,Per week,Weeks left,Cost per item,Order cost,Status,Profit lost a week',
      'Shield Case,Sky Blue,iPhone 13,4,0,0,0.5,0,200,800,Out of stock,300',
      'Shield Case,Black,iPhone 15,6,1,4,1,1,200,1200,Reorder,',
    ])
  })
})

describe('adConversationsByDesign', () => {
  it('adds up recent conversations by design', () => {
    const totals = adConversationsByDesign(
      [
        { day: '2026-12-01', ad_id: 'a', conversations: '10' },
        { day: '2026-12-05', ad_id: 'b', conversations: 5 },
        { day: '2026-10-01', ad_id: 'a', conversations: 99 },
        { day: '2026-12-05', ad_id: 'c', conversations: 7 },
      ],
      [
        { ad_id: 'a', product_name: 'Desert' },
        { ad_id: 'b', product_name: 'Desert Case' },
        { ad_id: 'c', product_name: null },
      ],
      '2026-11-12'
    )
    expect([...totals]).toEqual([['desert', 15]])
  })
})
