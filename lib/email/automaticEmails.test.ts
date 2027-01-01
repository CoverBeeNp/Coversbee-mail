/* eslint-disable @typescript-eslint/no-explicit-any -- a small stand-in database for tests */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const sendEmailMock = vi.fn()
const tokenMock = vi.fn()
vi.mock('@/lib/zoho/client', () => ({ sendEmail: (...args: any[]) => sendEmailMock(...args), getAccessToken: () => tokenMock() }))

import { MAX_PER_DAY, MAX_PER_HOUR, MAX_PER_RUN, roomToSend, sendAutomaticEmails } from './automaticEmails'

const now = new Date('2026-12-27T08:00:00Z')
const before = (hours: number) => new Date(now.getTime() - hours * 36e5).toISOString()
let tables: Record<string, any[]>

// Applies the filters the code asks for, so a missing filter fails a test.
function db(): any {
  return {
    from(table: string) {
      let rows = [...tables[table]]
      const at = (row: any, path: string) => path.split('.').reduce((value, key) => value?.[key], row)
      const query: any = {
        select: () => query,
        order: () => query,
        limit: () => query,
        eq: (c: string, v: any) => { rows = rows.filter((r) => at(r, c) === v); return query },
        ilike: (c: string, v: string) => { rows = rows.filter((r) => String(at(r, c) ?? '').toLowerCase() === v.toLowerCase()); return query },
        is: (c: string, v: any) => { rows = rows.filter((r) => (at(r, c) ?? null) === v); return query },
        not: (c: string) => { rows = rows.filter((r) => at(r, c) != null); return query },
        gte: (c: string, v: string) => { rows = rows.filter((r) => at(r, c) != null && Date.parse(at(r, c)) >= Date.parse(v)); return query },
        lte: (c: string, v: string) => { rows = rows.filter((r) => Date.parse(at(r, c)) <= Date.parse(v)); return query },
        range: () => query,
        in: (c: string, v: any[]) => { rows = rows.filter((r) => v.includes(at(r, c))); return query },
        insert: async (row: any) => { tables[table].push({ sent_at: now.toISOString(), ...row }); return { error: null } },
        delete: () => {
          const wanted: [string, any][] = []
          const remove: any = { eq: (c: string, v: any) => { wanted.push([c, v]); return remove }, then: (done: any) => { tables[table] = tables[table].filter((r) => !wanted.every(([c, v]) => r[c] === v)); done({ error: null }) } }
          return remove
        },
        upsert: (row: any) => {
          const taken = tables[table].some((r) => r.order_id === row.order_id && r.template === row.template)
          if (!taken) tables[table].push(row)
          rows = taken ? [] : [row]
          return query
        },
        then: (done: any) => done({ data: rows, error: null }),
      }
      return query
    },
  }
}

const order = (id: string, over: any = {}) => ({
  id, status: 'delivered', blanxer_status: 'Delivered', created_at: before(48), delivered_at: before(1), dispatched_at: before(30), customer_id: `c-${id}`,
  blanxer_order_number: id, parsed_items: [{ name: 'Silicon', variant: 'iPhone 15', color: 'Black', qty: 1, unitPrice: 799, lineTotal: 799 }], total: 899, address: 'Kathmandu',
  customers: { name: 'Asha', email: `${id}@example.com` }, ...over,
})
const fresh = (id: string, over: any = {}) => order(id, { status: 'received', blanxer_status: 'Processing', created_at: before(1), delivered_at: null, dispatched_at: null, ...over })
const run = () => sendAutomaticEmails(db(), { now, deadline: Date.now() + 60_000, wait: async () => {} })
const recipients = () => sendEmailMock.mock.calls.map((call) => call[1].to)

beforeEach(() => {
  tokenMock.mockReset().mockResolvedValue('t')
  sendEmailMock.mockReset().mockResolvedValue({ messageId: 'm' })
  tables = {
    automatic_emails: [{ template: 'received', on_since: before(24) }, { template: 'delivered', on_since: before(24) }],
    customers: [], orders: [], email_log: [], order_offers: [], raw_blanxer_products: [],
    restock_suggestions: [
      { product_name: 'Ice Case', option_name: 'Amber/iPhone 15', price: 699, stock: 2 },
      { product_name: 'Sucker Pro', option_name: 'Red', price: 149, stock: 5 },
    ],
  }
})

describe('sendAutomaticEmails', () => {
  it('sends nothing while both emails are off', async () => {
    tables.automatic_emails.forEach((row) => (row.on_since = null))
    tables.orders = [order('a'), fresh('b')]
    expect(await run()).toEqual({ sent: 0, failed: 0, paused: false, errors: [] })
    expect(sendEmailMock).not.toHaveBeenCalled()
  })

  it('sends each email once, with its own code', async () => {
    tables.orders = [order('a'), order('b'), fresh('c')]
    expect(await run()).toMatchObject({ sent: 3 })
    expect(await run()).toMatchObject({ sent: 0 })
    expect(recipients()).toEqual(['c@example.com', 'a@example.com', 'b@example.com'])
    const codes = tables.order_offers.filter((o) => o.template === 'delivered').map((o) => o.code)
    expect(new Set(codes).size).toBe(2)
    expect(sendEmailMock.mock.calls[1][1].htmlBody).toContain(codes[0])
    expect(tables.order_offers.find((o) => o.template === 'received').code).toBeNull()
  })

  it('leaves out orders it must not email', async () => {
    tables.orders = [
      order('before-switch-on', { delivered_at: before(30) }),
      order('returned', { blanxer_status: 'Returned' }),
      order('no-address', { customers: { name: 'X', email: null } }),
      order('already-sent'),
      fresh('already-left', { dispatched_at: before(0.5) }),
      fresh('too-old', { created_at: before(20) }),
    ]
    tables.email_log = [{ order_id: 'already-sent', template_used: 'delivered', status: 'sent', sent_at: before(1) }]
    expect(await run()).toMatchObject({ sent: 0, failed: 0 })
  })

  it('tells an unsubscribed customer without the offer', async () => {
    tables.orders = [order('a')]
    // Unsubscribed under another record of the same person.
    tables.customers = [{ id: 'other', email: 'A@example.com', subscribed_to_marketing: false }]
    await run()
    expect(sendEmailMock.mock.calls[0][1].htmlBody).not.toContain('BEE-')
    expect(tables.order_offers[0].code).toBeNull()
  })

  it('sends a few at a time and leaves the rest for the next run', async () => {
    tables.orders = Array.from({ length: MAX_PER_RUN + 2 }, (_, i) => order(`o${i}`))
    expect(await run()).toMatchObject({ sent: MAX_PER_RUN })
    expect(await run()).toMatchObject({ sent: 2 })
  })

  it('stops at a Zoho block, and stays stopped', async () => {
    tables.orders = [order('a'), order('b')]
    sendEmailMock.mockRejectedValue(new Error('550 5.4.6 Unusual sending activity detected'))
    expect(await run()).toEqual({ sent: 0, failed: 1, paused: true, errors: [] })
    expect(await run()).toEqual({ sent: 0, failed: 0, paused: true, errors: [] })
    expect(sendEmailMock).toHaveBeenCalledOnce()
  })

  it('sends the refused email by itself once the block is over', async () => {
    tables.orders = [order('a')]
    sendEmailMock.mockRejectedValueOnce(new Error('550 5.4.6 Unusual sending activity detected'))
    await run()
    tables.email_log[0].sent_at = before(2)
    expect(await run()).toMatchObject({ sent: 1, failed: 0 })
    expect(await run()).toMatchObject({ sent: 0 })
  })

  it('keeps every order for later while Zoho is disconnected', async () => {
    tables.orders = [order('a')]
    tokenMock.mockRejectedValueOnce(new Error('reconnect Zoho'))
    await expect(run()).rejects.toThrow('reconnect')
    expect(tables.order_offers).toEqual([])
    expect(await run()).toMatchObject({ sent: 1 })
  })

  it('stays under the hourly limit, counting emails staff sent', async () => {
    tables.orders = [order('a'), order('b'), order('c')]
    tables.email_log = Array.from({ length: MAX_PER_HOUR - 1 }, () => ({ template_used: 'cancelled', status: 'sent', sent_at: before(0.5) }))
    expect(await run()).toMatchObject({ sent: 1 })
    expect(await run()).toMatchObject({ sent: 0 })
  })
})

it('leaves room by the hour and by the day', () => {
  const sent = (count: number, hours: number) => Array.from({ length: count }, () => before(hours))
  expect(roomToSend([], now)).toBe(MAX_PER_RUN)
  expect(roomToSend(sent(MAX_PER_HOUR, 0.5), now)).toBe(0)
  expect(roomToSend(sent(MAX_PER_DAY - 1, 5), now)).toBe(1)
  expect(roomToSend(sent(MAX_PER_DAY, 30), now)).toBe(MAX_PER_RUN)
})

describe('the email after 8 weeks', () => {
  const weeks = (n: number) => before(n * 7 * 24)
  const old = (id: string, over: any = {}) => order(id, { created_at: weeks(8.1), delivered_at: weeks(7.8), customers: { name: 'Asha', email: `${id}@example.com`, phone: null, subscribed_to_marketing: true }, ...over })

  beforeEach(() => {
    tables.automatic_emails = [{ template: 'eight_weeks', on_since: before(48) }]
    tables.raw_blanxer_products = [
      { blanxer_product_id: 'n', name: 'Test Case', fetched_at: before(1), created_at: before(200), status: 'Active', categories: ['cases'], slug: 'test-case', image: null, payload: {} },
      { blanxer_product_id: 's', name: 'Sucker Pro', fetched_at: before(1), created_at: before(9000), status: 'Active', categories: ['extras'], slug: null, image: null, payload: {} },
    ]
    tables.restock_suggestions = [
      { product_id: 'n', product_name: 'Test Case', option_name: 'Black/iPhone 15', price: 900, stock: 2 },
      { product_id: 's', product_name: 'Sucker Pro', option_name: 'Red', price: 100, stock: 5 },
    ]
  })

  it('goes once, with a code and the price of the two together', async () => {
    tables.orders = [old('a')]
    expect(await run()).toMatchObject({ sent: 1 })
    expect(await run()).toMatchObject({ sent: 0 })
    const { htmlBody, subject } = sendEmailMock.mock.calls[0][1]
    expect(subject).toMatch(/^New cases/)
    expect(htmlBody).toContain('Rs 900</strong>')
    expect(htmlBody).toContain(tables.order_offers[0].code)
    expect(tables.email_log[0]).toMatchObject({ type: 'marketing', template_used: 'eight_weeks', status: 'sent' })
  })

  it('leaves out customers it must not email', async () => {
    const contact = (over: any) => ({ name: 'X', email: 'x@example.com', phone: null, subscribed_to_marketing: true, ...over })
    tables.orders = [
      old('too-soon', { created_at: weeks(7.9) }),
      old('past-it-when-turned-on', { created_at: weeks(8.5) }),
      old('returned', { blanxer_status: 'Returned' }),
      old('unsubscribed', { customers: contact({ subscribed_to_marketing: false }) }),
      old('unsubscribed-elsewhere'),
      old('emailed-lately'),
      old('back-by-address', { customers: contact({ email: 'Back@example.com' }) }),
      order('later-1', { created_at: weeks(2), customers: contact({ email: 'back@example.com' }) }),
      old('back-by-phone', { customers: contact({ email: 'p@example.com', phone: '9800000000' }) }),
      order('later-2', { created_at: weeks(2), customers: contact({ email: null, phone: '+977 980-0000000' }) }),
    ]
    tables.customers = [{ id: 'other', email: 'unsubscribed-elsewhere@example.com', subscribed_to_marketing: false }]
    tables.email_log = [{ customer_id: 'c-emailed-lately', template_used: 'comeback', status: 'sent', sent_at: before(24 * 20) }]
    expect(await run()).toMatchObject({ sent: 0, failed: 0 })
  })

  it('shares the daily limit with come-back emails sent by hand', async () => {
    tables.orders = [old('a'), old('b')]
    tables.email_log = Array.from({ length: 9 }, (_, i) => ({ customer_id: `x${i}`, template_used: 'comeback', status: 'sent', sent_at: before(3) }))
    expect(await run()).toMatchObject({ sent: 1 })
  })

  it('goes by the phone of an older order when the last one had only an accessory', async () => {
    const mine = { customer_id: 'c1', customers: { name: 'Asha', email: 'a@example.com', phone: null, subscribed_to_marketing: true } }
    tables.orders = [old('a', { ...mine, parsed_items: [{ name: 'Lens Cloth', variant: null, qty: 1, unitPrice: 50, lineTotal: 50 }] }), order('first', { ...mine, created_at: weeks(20) })]
    await run()
    expect(sendEmailMock.mock.calls[0][1].htmlBody).toContain('for your iPhone 15')
  })

  it('gets past customers with no case for their phone', async () => {
    const other = { parsed_items: [{ name: 'Silicon', variant: 'Samsung S23', qty: 1, unitPrice: 1, lineTotal: 1 }] }
    tables.orders = [...Array.from({ length: 12 }, (_, i) => old(`s${i}`, other)), old('fits')]
    expect(await run()).toMatchObject({ sent: 1 })
    expect(recipients()).toEqual(['fits@example.com'])
  })

  it('does not hold up Delivered when its own stock cannot be read', async () => {
    tables.automatic_emails.push({ template: 'delivered', on_since: before(48) })
    tables.orders = [old('a'), order('b')]
    tables.raw_blanxer_products.forEach((row) => (row.fetched_at = before(10)))
    expect(await run()).toMatchObject({ sent: 1, errors: [expect.stringMatching(/hours old/)] })
    expect(recipients()).toEqual(['b@example.com'])
    expect(tables.order_offers).toHaveLength(1)
  })

  it('waits, without using up the order, while the Sucker Pro is out of stock', async () => {
    tables.orders = [old('a')]
    tables.restock_suggestions[1].stock = 0
    expect(await run()).toMatchObject({ sent: 0 })
    expect(tables.order_offers).toEqual([])
  })
})
