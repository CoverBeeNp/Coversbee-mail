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

describe('expense_repayments', () => {
  it('goes with its expense', () =>
    inRollback(db, async () => {
      const [category] = await db.query<{ id: string }>(`insert into expense_categories (name) values ('Repay test') returning id`)
      const [expense] = await db.query<{ id: string }>(`insert into expenses (category_id, amount, expense_date, paid_by) values ($1, 40000, '2026-11-09', 'Asha') returning id`, [category.id])
      await db.query(`insert into expense_repayments (expense_id) values ($1)`, [expense.id])
      expect(await db.query(`select paid_on from expense_repayments`)).toEqual([{ paid_on: null }])
      await db.query(`delete from expenses where id = $1`, [expense.id])
      expect(await db.query(`select 1 from expense_repayments`)).toEqual([])
    }))
})

describe('order_offers', () => {
  it('starts with every automatic email off', async () => {
    expect(await db.query(`select template, on_since from automatic_emails order by template`)).toEqual([
      { template: 'delivered', on_since: null },
      { template: 'eight_weeks', on_since: null },
      { template: 'received', on_since: null },
    ])
  })

  it('takes an order once per email, and gives a code to one order only', () =>
    inRollback(db, async () => {
      await addCustomer()
      await addOrder({ id: orderId(901), blanxerId: 'offer-1', createdAt: '2026-12-27T06:00:00Z', total: 899 })
      await addOrder({ id: orderId(902), blanxerId: 'offer-2', createdAt: '2026-12-27T06:00:00Z', total: 899 })
      const claim = (order: number, code: string | null, template = 'delivered') =>
        db.query(
          `insert into order_offers (order_id, customer_id, template, code, expires_at) values ($1, $2, $3, $4, now()) on conflict (order_id, template) do nothing returning code`,
          [orderId(order), CUSTOMER, template, code]
        )
      expect(await claim(901, 'BEE-AAAAAA')).toHaveLength(1)
      expect(await claim(901, 'BEE-BBBBBB')).toHaveLength(0)
      expect(await claim(901, null, 'received')).toHaveLength(1)
      expect(await claim(901, 'BEE-CCCCCC', 'eight_weeks')).toHaveLength(1)
      await expect(claim(902, 'BEE-AAAAAA')).rejects.toThrow(/unique/)
    }))
})

describe('close_month', () => {
  const closing = (categoryId: string, change: Record<string, unknown> = {}) => JSON.stringify({
    month: '2026-11',
    next_month: '2026-12',
    costs: [
      { category_id: categoryId, amount: 6000, amount_usd: 40, expense_date: '2026-11-30', paid_to: 'Meta', paid_by: 'Asha', note: 'Ads', owed: true, repay_to: 'Bina' },
      { category_id: categoryId, amount: 8000, amount_usd: null, expense_date: '2026-11-30', paid_to: 'Operator', paid_by: 'Coversbee', note: 'Salary', owed: false },
    ],
    order: { number: 'DARAZ-2026-11', total: 600, items: [{ name: 'Daraz sale', qty: 1, lineTotal: 600 }], created_at: '2026-11-30T06:15:00Z' },
    statement: { month: '2026-11', revenue: 600, expenses: 14000, profit: -13400, margin_percent: 0, opening_balance: null, closing_balance: 162600, balance_as_of: '2026-11-30T12:00:00Z', return_amount: 0, category_breakdown: [], top_products: [], top_colors: [], top_device_models: [] },
    figures: { month: '2026-11' },
    next_target: 60000,
    ...change,
  })
  const counts = async () => (await db.query<Record<string, number>>(
    `select (select count(*) from expenses)::int as expenses, (select count(*) from expense_repayments)::int as owed, (select count(*) from orders where source = 'manual')::int as sales,
            (select count(*) from monthly_statements)::int as statements, (select count(*) from month_reports)::int as reports, (select coalesce(sum(amount), 0) from sales_targets)::int as target`
  ))[0]
  const addCategory = async () => (await db.query<{ id: string }>(`insert into expense_categories (name) values ('Close test') returning id`))[0].id

  it('records the whole month once', () =>
    inRollback(db, async () => {
      const category = await addCategory()
      await db.query(`select close_month($1::jsonb)`, [closing(category)])
      expect(await counts()).toEqual({ expenses: 2, owed: 1, sales: 1, statements: 1, reports: 1, target: 60000 })
      expect(await db.query(`select repay_to, paid_on from expense_repayments`)).toEqual([{ repay_to: 'Bina', paid_on: null }])
      const [day] = await db.query(`select revenue::float8 as revenue, expenses::float8 as expenses from daily_metrics where day = '2026-11-30'`)
      expect(day).toEqual({ revenue: 600, expenses: 14000 })
      await expect(db.query(`select close_month($1::jsonb)`, [closing(category)])).rejects.toThrow(/already closed/)
    }))
  it('updates its figures, keeping the balance, the notes, the earlier version and every other month', () =>
    inRollback(db, async () => {
      await db.query(`select close_month($1::jsonb)`, [closing(await addCategory())])
      await db.query(`update monthly_statements set notes = 'Kept'`)
      await db.query(`insert into monthly_statements select (jsonb_populate_record(m, jsonb_build_object('month', '2026-10', 'id', gen_random_uuid()))).* from monthly_statements m`)
      await db.query(`insert into month_reports select (jsonb_populate_record(r, '{"month":"2026-10","figures":{"rate":140}}'::jsonb)).* from month_reports r`)
      const other = () => db.query(`select to_jsonb(m) as statement, r.figures from monthly_statements m join month_reports r using (month) where month = '2026-10'`)
      const before = await other()
      expect(before).toHaveLength(1)
      const statement = { revenue: 600, expenses: 13900, profit: -13300, margin_percent: 0, closing_balance: 1, category_breakdown: [], top_products: [], top_colors: [], top_device_models: [] }
      await db.query(`select update_month_figures($1::jsonb)`, [JSON.stringify({ month: '2026-11', statement, figures: { month: '2026-11', newer: true } })])
      expect(await db.query(`select expenses::float8 as expenses, closing_balance::float8 as balance, notes from monthly_statements where month = '2026-11'`)).toEqual([{ expenses: 13900, balance: 162600, notes: 'Kept' }])
      expect(await db.query(`select figures ->> 'newer' as newer from month_reports where month = '2026-11'`)).toEqual([{ newer: 'true' }])
      expect(await db.query(`select (statement ->> 'expenses')::float8 as expenses, figures ->> 'newer' as newer from month_versions`)).toEqual([{ expenses: 14000, newer: null }])
      expect(await other()).toEqual(before)
      await expect(db.query(`select update_month_figures('{"month":"2020-01"}'::jsonb)`)).rejects.toThrow(/not saved/)
    }))
  it('saves nothing when any part fails', () =>
    inRollback(db, async () => {
      const category = await addCategory()
      await db.query('savepoint before_close')
      await expect(db.query(`select close_month($1::jsonb)`, [closing(category, { next_target: -5 })])).rejects.toThrow(/check constraint/)
      await db.query('rollback to savepoint before_close')
      expect(await counts()).toEqual({ expenses: 0, owed: 0, sales: 0, statements: 0, reports: 0, target: 0 })
    }))
  it('cannot be run by logged-out visitors', () =>
    inRollback(db, async () => {
      await db.query('set local role anon')
      await expect(db.query(`select close_month('{}'::jsonb)`)).rejects.toThrow(/permission denied/)
    }))
})

describe('expense_bills', () => {
  it('go with their expense', () =>
    inRollback(db, async () => {
      const [category] = await db.query<{ id: string }>(`insert into expense_categories (name) values ('Bill test') returning id`)
      const [expense] = await db.query<{ id: string }>(`insert into expenses (category_id, amount, expense_date) values ($1, 100, '2026-11-09') returning id`, [category.id])
      await db.query(`insert into expense_bills (expense_id, path, name, size_bytes) values ($1, 'a/b.pdf', 'b.pdf', 10)`, [expense.id])
      await db.query(`delete from expenses where id = $1`, [expense.id])
      expect(await db.query(`select 1 from expense_bills`)).toEqual([])
    }))
})

describe('events', () => {
  it('starts with events in date order, and refuses one that ends before it starts', () =>
    inRollback(db, async () => {
      const rows = await db.query<{ name: string; day: string }>(`select name, starts_on::text as day from events order by starts_on`)
      expect(rows.length).toBe(33)
      expect(rows).toContainEqual({ name: 'Nepali New Year 2084', day: '2027-04-14' })
      await expect(db.query(`insert into events (name, starts_on, ends_on) values ('Backwards', '2027-02-02', '2027-02-01')`)).rejects.toThrow(/check constraint/)
    }))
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
    'expense_repayments',
    'month_reports',
    'month_versions',
    'expense_bills',
    'automatic_emails',
    'order_offers',
    'events',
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
