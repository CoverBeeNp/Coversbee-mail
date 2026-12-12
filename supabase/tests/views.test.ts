import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { inRollback, openDb, type Db } from './db'

// Checks the rules the clean and report views apply (migrations 0016 to 0021)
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

describe('access', () => {
  it.each(['raw_blanxer_orders', 'meta_ad_accounts', 'raw_meta_ad_insights', 'stg_orders', 'stg_ad_results', 'daily_metrics'])(
    'logged-out visitors cannot read %s',
    (relation) =>
      inRollback(db, async () => {
        await db.query('set local role anon')
        await expect(db.query(`select 1 from ${relation} limit 1`)).rejects.toThrow(/permission denied/)
      })
  )
})
