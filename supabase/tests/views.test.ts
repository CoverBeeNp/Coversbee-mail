import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { inRollback, openDb, type Db } from './db'

// Checks the rules the clean and report views apply (migrations 0016 to 0023)
// on a real schema. See ./db.ts for where the database comes from.

let db: Db

beforeAll(async () => {
  db = await openDb()
}, 120_000)

afterAll(async () => {
  await db?.close()
})

const CUSTOMER = '00000000-0000-0000-0000-0000000000c1'

async function addCustomer(id = CUSTOMER) {
  await db.query(`insert into customers (id, name) values ($1, 'Test customer')`, [id])
}

async function addOrder(values: {
  id: string
  blanxerId: string
  createdAt: string
  total: number
  deliveryCharge?: number
  status?: string
  customerId?: string | null
  source?: string
  items?: { name: string; qty: number }[]
  payload?: Record<string, unknown> | null
}) {
  await db.query(
    `insert into orders (id, blanxer_id, customer_id, total, delivery_charge, blanxer_status, created_at, source, parsed_items)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)`,
    [
      values.id,
      values.blanxerId,
      values.customerId === undefined ? CUSTOMER : values.customerId,
      values.total,
      values.deliveryCharge ?? 0,
      values.status ?? 'Delivered',
      values.createdAt,
      values.source ?? 'blanxer',
      JSON.stringify(values.items ?? []),
    ]
  )
  if (values.payload !== null) {
    await db.query(
      `insert into raw_blanxer_orders (blanxer_id, order_number, list_created_at, payload) values ($1, $1, $2, $3::jsonb)`,
      [values.blanxerId, values.createdAt, JSON.stringify(values.payload ?? {})]
    )
  }
}

function orderId(n: number): string {
  return `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`
}

describe('number helpers', () => {
  it('raw_number reads only JSON numbers', async () => {
    const [row] = await db.query<{ num: number | null; str: number | null }>(
      `select raw_number('12.5'::jsonb)::float8 as num, raw_number('"12"'::jsonb)::float8 as str`
    )
    expect(row).toEqual({ num: 12.5, str: null })
  })

  it('raw_decimal also reads plain numeric strings, as Meta sends them', async () => {
    const [row] = await db.query<Record<string, number | null>>(
      `select raw_decimal('"3.25"'::jsonb)::float8 as plain, raw_decimal('7'::jsonb)::float8 as num,
              raw_decimal('"abc"'::jsonb)::float8 as word, raw_decimal('"1e5"'::jsonb)::float8 as exp`
    )
    expect(row).toEqual({ plain: 3.25, num: 7, word: null, exp: null })
  })
})

describe('stg_orders', () => {
  it('dates orders by the Nepal day, not the UTC day', () =>
    inRollback(db, async () => {
      await addCustomer()
      // 19:00 UTC on March 31 is 00:45 on April 1 in Nepal.
      await addOrder({ id: orderId(1), blanxerId: 'b1', createdAt: '2026-03-31T19:00:00Z', total: 1000 })
      const [row] = await db.query<{ order_day: string }>(`select order_day::text from stg_orders where blanxer_id = 'b1'`)
      expect(row.order_day).toBe('2026-04-01')
    }))

  it('labels channels from Blanxer and manual orders', () =>
    inRollback(db, async () => {
      await addCustomer()
      await addOrder({ id: orderId(1), blanxerId: 'staff', createdAt: '2026-03-02T06:00:00Z', total: 1, payload: { channel: 1 } })
      await addOrder({ id: orderId(2), blanxerId: 'web', createdAt: '2026-03-02T06:00:00Z', total: 1, payload: { channel: 2 } })
      await addOrder({ id: orderId(3), blanxerId: 'text', createdAt: '2026-03-02T06:00:00Z', total: 1, payload: { channel: '2' } })
      await addOrder({ id: orderId(4), blanxerId: 'hand', createdAt: '2026-03-02T06:00:00Z', total: 1, source: 'manual', payload: null })
      const rows = await db.query<{ blanxer_id: string; channel: string | null }>(
        `select blanxer_id, channel from stg_orders order by blanxer_id`
      )
      expect(Object.fromEntries(rows.map((r) => [r.blanxer_id, r.channel]))).toEqual({
        hand: 'manual',
        staff: 'staff',
        text: null,
        web: 'website',
      })
    }))

  it('numbers each customer’s revenue orders and skips cancelled ones', () =>
    inRollback(db, async () => {
      await addCustomer()
      await addOrder({ id: orderId(1), blanxerId: 'first', createdAt: '2026-03-01T06:00:00Z', total: 1 })
      await addOrder({ id: orderId(2), blanxerId: 'cancelled', createdAt: '2026-03-02T06:00:00Z', total: 1, status: 'Cancelled' })
      await addOrder({ id: orderId(3), blanxerId: 'second', createdAt: '2026-03-03T06:00:00Z', total: 1 })
      const rows = await db.query<{ blanxer_id: string; seq: number | null }>(
        `select blanxer_id, customer_order_seq::int as seq from stg_orders`
      )
      expect(Object.fromEntries(rows.map((r) => [r.blanxer_id, r.seq]))).toEqual({ first: 1, cancelled: null, second: 2 })
    }))
})

describe('stg_order_items', () => {
  it('pairs lines with Blanxer costs and treats a zero cost as missing', () =>
    inRollback(db, async () => {
      await addCustomer()
      await addOrder({
        id: orderId(1),
        blanxerId: 'b1',
        createdAt: '2026-03-02T06:00:00Z',
        total: 900,
        items: [
          { name: 'Case A', qty: 2 },
          { name: 'Case B', qty: 1 },
        ],
        payload: {
          ordered_products: [
            { product_name: 'Case A', cost_per_item: 150 },
            { product_name: 'Case B', cost_per_item: 0 },
          ],
        },
      })
      const rows = await db.query<{ product_name: string; line_cost: number | null }>(
        `select product_name, line_cost::float8 as line_cost from stg_order_items order by line_number`
      )
      expect(rows).toEqual([
        { product_name: 'Case A', line_cost: 300 },
        { product_name: 'Case B', line_cost: null },
      ])
    }))
})

describe('Meta ad views', () => {
  async function addAdRow(account: string, adId: string, day: string, payload: Record<string, unknown>) {
    await db.query(`insert into raw_meta_ad_insights (ad_account_id, ad_id, day, payload) values ($1, $2, $3, $4::jsonb)`, [
      account,
      adId,
      day,
      JSON.stringify(payload),
    ])
  }

  it('pivots the boost results and turns malformed actions into zero', () =>
    inRollback(db, async () => {
      await db.query(`insert into meta_ad_accounts (ad_account_id, currency) values ('502', 'USD')`)
      await addAdRow('502', 'ad1', '2026-03-02', {
        spend: '3.25',
        impressions: '1200',
        ad_name: 'Post A',
        actions: [
          { action_type: 'onsite_conversion.messaging_conversation_started_7d', value: '7' },
          { action_type: 'onsite_conversion.messaging_user_depth_3_message_send', value: '4' },
          { action_type: 'omni_purchase', value: '2' },
          { action_type: 'post_engagement', value: '50' },
        ],
      })
      await addAdRow('502', 'ad2', '2026-03-02', { spend: '1.00', actions: 'oops' })
      const rows = await db.query<Record<string, unknown>>(
        `select ad_id, currency, spend::float8 as spend, conversations::int as conversations,
                deep_conversations::int as deep, meta_orders::int as meta_orders, engagements::int as engagements
         from stg_ad_results order by ad_id`
      )
      expect(rows).toEqual([
        { ad_id: 'ad1', currency: 'USD', spend: 3.25, conversations: 7, deep: 4, meta_orders: 2, engagements: 50 },
        { ad_id: 'ad2', currency: 'USD', spend: 1, conversations: 0, deep: 0, meta_orders: 0, engagements: 0 },
      ])
    }))

  it('lists every currency on a day that mixes ad accounts', () =>
    inRollback(db, async () => {
      await db.query(`insert into meta_ad_accounts (ad_account_id, currency) values ('502', 'USD'), ('777', 'NPR')`)
      await addAdRow('502', 'ad1', '2026-03-02', { spend: '3' })
      await addAdRow('777', 'ad9', '2026-03-02', { spend: '500' })
      await addAdRow('502', 'ad1', '2026-03-03', { spend: '2' })
      const rows = await db.query<{ day: string; ad_spend: number; ad_currency: string }>(
        `select day::text, ad_spend::float8 as ad_spend, ad_currency from daily_metrics
         where day in ('2026-03-02', '2026-03-03') order by day`
      )
      expect(rows).toEqual([
        { day: '2026-03-02', ad_spend: 503, ad_currency: 'NPR,USD' },
        { day: '2026-03-03', ad_spend: 2, ad_currency: 'USD' },
      ])
    }))
})

describe('ad audience views', () => {
  async function addAudience(adId: string, day: string, age: string, gender: string, payload: Record<string, unknown>) {
    await db.query(
      `insert into raw_meta_ad_audience (ad_account_id, ad_id, day, age, gender, payload) values ('502', $1, $2, $3, $4, $5::jsonb)`,
      [adId, day, age, gender, JSON.stringify(payload)]
    )
  }

  it('reads results per age band and gender, with missing actions as 0', () =>
    inRollback(db, async () => {
      await db.query(`insert into meta_ad_accounts (ad_account_id, currency) values ('502', 'USD')`)
      await addAudience('ad1', '2026-03-02', '18-24', 'female', {
        spend: '0.75',
        impressions: '300',
        actions: [
          { action_type: 'onsite_conversion.messaging_conversation_started_7d', value: '4' },
          { action_type: 'onsite_conversion.messaging_user_depth_3_message_send', value: '2' },
          { action_type: 'post_engagement', value: '9' },
        ],
      })
      await addAudience('ad1', '2026-03-02', '25-34', 'male', { spend: '0.25', impressions: '100' })

      const rows = await db.query<Record<string, unknown>>(
        `select age, gender, currency, spend::float8 as spend, impressions::int as impressions, conversations::int as conversations,
                deep_conversations::int as deep, meta_orders::int as meta_orders
         from stg_ad_audience order by age`
      )
      expect(rows).toEqual([
        { age: '18-24', gender: 'female', currency: 'USD', spend: 0.75, impressions: 300, conversations: 4, deep: 2, meta_orders: 0 },
        { age: '25-34', gender: 'male', currency: 'USD', spend: 0.25, impressions: 100, conversations: 0, deep: 0, meta_orders: 0 },
      ])
    }))

  it('adds up boosts by design, with unmatched boosts under no design', () =>
    inRollback(db, async () => {
      const conv = (value: string) => ({ actions: [{ action_type: 'onsite_conversion.messaging_conversation_started_7d', value }] })
      await addAudience('ad1', '2026-03-02', '18-24', 'female', { spend: '1', ...conv('3') })
      await addAudience('ad2', '2026-03-02', '18-24', 'female', { spend: '2', ...conv('5') })
      await addAudience('ad3', '2026-03-02', '18-24', 'female', { spend: '4', ...conv('1') })
      await db.query(`insert into meta_ads (ad_id, ad_account_id, name, caption, payload) values
        ('ad1', '502', 'A', 'Meet the Shield Case', '{}'), ('ad2', '502', 'B', '#shieldcase', '{}'), ('ad3', '502', 'C', 'Big sale', '{}')`)
      await db.query(`insert into meta_ad_products (ad_id, product_name, matched_by) values
        ('ad1', 'Shield Case', 'caption'), ('ad2', 'Shield Case', 'caption'), ('ad3', null, 'none')`)

      const rows = await db.query<Record<string, unknown>>(
        `select product_name, spend::float8 as spend, conversations::int as conversations, boosts::int as boosts, row_key
         from ad_audience_by_product order by product_name nulls last`
      )
      expect(rows).toEqual([
        { product_name: 'Shield Case', spend: 3, conversations: 8, boosts: 2, row_key: '2026-03-02|Shield Case|female|18-24' },
        { product_name: null, spend: 4, conversations: 1, boosts: 1, row_key: '2026-03-02||female|18-24' },
      ])
      const ads = await db.query<Record<string, unknown>>(`select ad_id, product_name, matched_by from stg_ads order by ad_id`)
      expect(ads).toEqual([
        { ad_id: 'ad1', product_name: 'Shield Case', matched_by: 'caption' },
        { ad_id: 'ad2', product_name: 'Shield Case', matched_by: 'caption' },
        { ad_id: 'ad3', product_name: null, matched_by: 'none' },
      ])
    }))
})

describe('restock views', () => {
  // Midday UTC `days` ago, which is the same Nepal date as UTC.
  function daysAgo(days: number): string {
    const date = new Date()
    date.setUTCHours(6, 0, 0, 0)
    date.setUTCDate(date.getUTCDate() - days)
    return date.toISOString()
  }

  async function addProduct(id: string, fetchedAt: string, createdDaysAgo: number, variants: { id: string; stock: number; cost?: number }[]) {
    const payload = {
      _id: id,
      name: `Case ${id}`,
      status: 'Active',
      created_at: daysAgo(createdDaysAgo),
      variants: variants.map((v) => ({ _id: v.id, option_name: `Black/iPhone ${v.id}`, quantity: v.stock, cost_per_item: v.cost ?? 200, price: 700 })),
    }
    await db.query(`insert into raw_blanxer_products (blanxer_product_id, name, payload, fetched_at) values ($1, $2, $3::jsonb, $4)`, [
      id,
      payload.name,
      JSON.stringify(payload),
      fetchedAt,
    ])
  }

  let n = 100
  async function sell(productId: string, variantId: string, qty: number, days: number, status = 'Delivered') {
    n++
    const name = `Case ${productId}`
    await addOrder({
      id: orderId(n),
      blanxerId: `sale-${n}`,
      createdAt: daysAgo(days),
      total: 700 * qty,
      status,
      items: [{ name, qty }],
      payload: { ordered_products: [{ product_name: name, variant_id: variantId }] },
    })
  }

  type Suggestion = Record<string, unknown>
  async function suggestions(): Promise<Record<string, Suggestion>> {
    const rows = await db.query<Suggestion & { variant_id: string }>(
      `select variant_id, units_7::int as u7, units_30::int as u30, units_90::int as u90, window_days::int as window_days,
              weekly_rate::float8 as rate, weeks_left::float8 as weeks_left, order_qty, order_cost::float8 as order_cost, status, trend
       from restock_suggestions`
    )
    return Object.fromEntries(rows.map(({ variant_id, ...rest }) => [variant_id, rest]))
  }

  it('works out sales speed, weeks left and how many to order', () =>
    inRollback(db, async () => {
      await addCustomer()
      const latest = new Date().toISOString()
      await addProduct('P', latest, 200, [
        { id: 'v1', stock: 0 },
        { id: 'v2', stock: 50 },
        { id: 'v3', stock: 2 },
      ])
      await addProduct('NEW', latest, 10, [{ id: 'n1', stock: 1 }])
      // Removed from the store before the latest read.
      await addProduct('OLD', '2020-01-01T00:00:00Z', 400, [{ id: 'o1', stock: 9 }])
      await sell('P', 'v1', 2, 2)
      await sell('P', 'v1', 1, 60)
      await sell('P', 'v1', 5, 3, 'Cancelled')
      await sell('P', 'v2', 4, 20)
      await sell('NEW', 'n1', 2, 5)

      const rows = await suggestions()
      expect(Object.keys(rows).sort()).toEqual(['n1', 'v1', 'v2', 'v3'])
      // 2 in 30 days and 3 in 90: (0.467 + 0.233) / 2 = 0.35 a week. None left, so
      // order 0.35 x (3 lead + 4 cover + 1 safety) = 2.8, rounded up to 3.
      expect(rows.v1).toEqual({ u7: 2, u30: 2, u90: 3, window_days: 90, rate: 0.35, weeks_left: 0, order_qty: 3, order_cost: 600, status: 'out', trend: 'up' })
      expect(rows.v2).toMatchObject({ u30: 4, rate: 0.622, weeks_left: 80.4, order_qty: 0, status: 'ok' })
      expect(rows.v3).toMatchObject({ u90: 0, rate: 0, weeks_left: null, order_qty: 0, status: 'no_recent_sales', trend: null })
      // Listed 10 days ago, so its pace is over 14 days, not 90: 1 a week, 1 left.
      expect(rows.n1).toMatchObject({ window_days: 14, rate: 1, weeks_left: 1, order_qty: 7, status: 'reorder' })
    }))

  it('follows the weeks set on the page', () =>
    inRollback(db, async () => {
      await addCustomer()
      await addProduct('P', new Date().toISOString(), 200, [{ id: 'v1', stock: 0 }])
      await sell('P', 'v1', 2, 2)
      await sell('P', 'v1', 1, 60)
      await db.query(`update restock_settings set lead_weeks = 9`)
      // By road: 0.35 x (9 + 4 + 1) = 4.9, rounded up to 5.
      expect((await suggestions()).v1).toMatchObject({ order_qty: 5 })
    }))
})

describe('daily_metrics', () => {
  it('counts revenue net of delivery, splits website and staff orders, and keeps expense-only days', () =>
    inRollback(db, async () => {
      await addCustomer()
      await addOrder({ id: orderId(1), blanxerId: 'web', createdAt: '2026-03-02T06:00:00Z', total: 1100, deliveryCharge: 100, payload: { channel: 2 } })
      await addOrder({ id: orderId(2), blanxerId: 'staff', createdAt: '2026-03-02T06:00:00Z', total: 600, deliveryCharge: 100, payload: { channel: 1 } })
      await addOrder({ id: orderId(3), blanxerId: 'gone', createdAt: '2026-03-02T06:00:00Z', total: 900, status: 'Cancelled', payload: { channel: 2 } })
      const [category] = await db.query<{ id: string }>(`insert into expense_categories (name) values ('Test category') returning id`)
      await db.query(`insert into expenses (category_id, amount, expense_date) values ($1, 250, '2026-02-27')`, [category.id])

      const rows = await db.query<Record<string, unknown>>(
        `select day::text, orders::int as orders, cancelled_orders::int as cancelled, revenue::float8 as revenue,
                website_orders::int as website, website_revenue::float8 as website_revenue,
                staff_orders::int as staff, staff_revenue::float8 as staff_revenue, expenses::float8 as expenses
         from daily_metrics where day in ('2026-02-27', '2026-03-02') order by day`
      )
      expect(rows).toEqual([
        { day: '2026-02-27', orders: 0, cancelled: 0, revenue: 0, website: 0, website_revenue: 0, staff: 0, staff_revenue: 0, expenses: 250 },
        { day: '2026-03-02', orders: 2, cancelled: 1, revenue: 1500, website: 1, website_revenue: 1000, staff: 1, staff_revenue: 500, expenses: 0 },
      ])
    }))
})

describe('sales_targets', () => {
  it('keeps one target a month and refuses bad months and amounts', async () => {
    const add = (month: string, amount: number) => inRollback(db, async () => {
      await db.query(`insert into sales_targets (month, amount) values ($1, $2)`, [month, amount])
    })
    await add('2026-12', 0)
    await expect(add('2026-13', 100)).rejects.toThrow(/check constraint/)
    await expect(add('2026-12', -1)).rejects.toThrow(/check constraint/)
  })
})

describe('access', () => {
  it.each([
    'raw_blanxer_orders',
    'meta_ad_accounts',
    'raw_meta_ad_insights',
    'raw_meta_ad_audience',
    'meta_ads',
    'meta_ad_products',
    'stg_orders',
    'stg_ad_results',
    'stg_ad_audience',
    'stg_ads',
    'ad_audience_by_product',
    'raw_blanxer_products',
    'restock_settings',
    'sales_targets',
    'stg_product_variants',
    'variant_sales',
    'restock_suggestions',
    'daily_metrics',
  ])(
    'logged-out visitors cannot read %s',
    (relation) =>
      inRollback(db, async () => {
        await db.query('set local role anon')
        await expect(db.query(`select 1 from ${relation} limit 1`)).rejects.toThrow(/permission denied/)
      })
  )
})
