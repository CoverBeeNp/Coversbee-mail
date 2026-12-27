/* eslint-disable @typescript-eslint/no-explicit-any -- a small stand-in database for tests */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const sendEmailMock = vi.fn()
vi.mock('@/lib/zoho/client', () => ({ sendEmail: (...args: any[]) => sendEmailMock(...args) }))

import { MAX_PER_RUN, sendAutomaticEmails } from './automaticEmails'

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
        in: (c: string, v: any[]) => { rows = rows.filter((r) => v.includes(at(r, c))); return query },
        insert: async (row: any) => { tables[table].push({ sent_at: now.toISOString(), ...row }); return { error: null } },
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
    expect(await run()).toEqual({ sent: 0, failed: 0, paused: false })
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
    expect(await run()).toEqual({ sent: 0, failed: 1, paused: true })
    expect(await run()).toEqual({ sent: 0, failed: 0, paused: true })
    expect(sendEmailMock).toHaveBeenCalledOnce()
  })
})
