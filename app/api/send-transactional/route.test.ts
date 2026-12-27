/* eslint-disable @typescript-eslint/no-explicit-any -- mock supabase/request casts for tests */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { NextRequest } from 'next/server'

const sendEmailMock = vi.fn()
let order: any
let blocks: any[] = []
const logInserts: any[] = []

vi.mock('@/lib/auth/requireStaff', () => ({ requireStaff: async () => ({ id: 'staff-1' }) }))
vi.mock('@/lib/zoho/client', () => ({ sendEmail: (...args: any[]) => sendEmailMock(...args) }))
vi.mock('@/lib/supabase/server', () => ({
  createServiceClient: () => ({
    from: (table: string) => {
      if (table === 'orders') {
        return {
          select: () => ({ eq: () => ({ single: async () => ({ data: order, error: null }) }) }),
          update: () => ({ eq: async () => ({ error: null }) }),
        }
      }
      return {
        insert: async (values: any) => { logInserts.push(values); return { error: null } },
        select: () => ({ eq: () => ({ gte: async () => ({ data: blocks, error: null }) }) }),
      }
    },
  }),
}))

vi.mock('@/lib/customers/unsubscribed', () => ({ hasUnsubscribed: async () => true }))

import { POST } from './route'

function request(status = 'delivered'): NextRequest {
  return { json: async () => ({ orderId: 'o1', status }) } as unknown as NextRequest
}

const baseOrder = {
  id: 'o1', blanxer_order_number: '1747', parsed_items: [], total: 969, address: null,
  customer_id: 'c1', customers: { name: 'Nees', email: 'nees@example.com' },
}

describe('POST /api/send-transactional', () => {
  beforeEach(() => {
    blocks = []
    logInserts.length = 0
    sendEmailMock.mockReset()
    sendEmailMock.mockResolvedValue({ messageId: 'm1' })
  })

  it('refuses to email the customer of an order outside the email workflow', async () => {
    order = { ...baseOrder, status: null }
    const res = await POST(request())
    expect(res.status).toBe(409)
    expect(sendEmailMock).not.toHaveBeenCalled()
  })

  it('refuses an order with no customer, since there is no one to email or log against', async () => {
    order = { ...baseOrder, status: 'received', customer_id: null, customers: null }
    const res = await POST(request())
    expect(res.status).toBe(409)
    expect(sendEmailMock).not.toHaveBeenCalled()
  })

  it('sends for an order in the email workflow', async () => {
    order = { ...baseOrder, status: 'received' }
    const res = await POST(request())
    expect(res.status).toBe(200)
    expect(sendEmailMock).toHaveBeenCalledOnce()
  })

  it('refuses an email the app no longer sends', async () => {
    order = { ...baseOrder, status: 'dispatched' }
    const res = await POST(request('dispatched'))
    expect(res.status).toBe(400)
    expect(sendEmailMock).not.toHaveBeenCalled()
  })

  it('waits after a Zoho block, without logging another failure', async () => {
    order = { ...baseOrder, status: 'delivered' }
    blocks = [{ sent_at: new Date().toISOString(), error_message: 'Unusual sending activity detected' }]
    const res = await POST(request())
    expect(res.status).toBe(409)
    expect(sendEmailMock).not.toHaveBeenCalled()
    expect(logInserts).toHaveLength(0)
  })
})
