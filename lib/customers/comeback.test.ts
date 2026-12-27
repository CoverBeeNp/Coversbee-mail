/* eslint-disable @typescript-eslint/no-explicit-any -- mock supabase for tests */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const sendEmailMock = vi.fn()
let customer: any
let sameEmail: any[]
let recent: any[]
let blocks: any[]
const inserts: any[] = []

vi.mock('@/lib/auth/requireUser', () => ({ requireUser: async () => ({ id: 'u1' }) }))
vi.mock('@/lib/zoho/client', () => ({ sendEmail: (...args: any[]) => sendEmailMock(...args) }))
vi.mock('@/lib/supabase/server', () => ({
  createServiceClient: () => ({
    from: (table: string) =>
      table === 'customers'
        ? { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: customer, error: null }) }), ilike: () => ({ eq: () => ({ limit: async () => ({ data: sameEmail, error: null }) }) }) }) }
        : {
            insert: async (values: any) => { inserts.push(values); return { error: null } },
            select: () => ({
              eq: (column: string) =>
                column === 'status'
                  ? { gte: async () => ({ data: blocks, error: null }) }
                  : { eq: () => ({ gte: async () => ({ data: recent, error: null }) }) },
            }),
          },
  }),
}))

import { sendComeback } from './comeback'
import { COMEBACK_DAILY_LIMIT } from './comebackText'

describe('sendComeback', () => {
  beforeEach(() => {
    customer = { id: 'c1', name: 'Asha', email: 'asha@example.com', subscribed_to_marketing: true }
    recent = []
    sameEmail = []
    blocks = []
    inserts.length = 0
    sendEmailMock.mockReset().mockResolvedValue({ messageId: 'm1' })
  })

  it('sends and records the email', async () => {
    expect(await sendComeback('c1', 'Hello', 'A new case?')).toBeNull()
    expect(sendEmailMock).toHaveBeenCalledOnce()
    expect(inserts).toEqual([expect.objectContaining({ customer_id: 'c1', type: 'marketing', template_used: 'comeback', status: 'sent' })])
  })

  it.each([
    ['an unsubscribed customer', () => { customer.subscribed_to_marketing = false }, /unsubscribed/],
    ['someone unsubscribed under another record', () => { sameEmail = [{ id: 'other' }] }, /unsubscribed/],
    ['a customer with no address', () => { customer.email = null }, /no email/],
    ['a customer emailed lately', () => { recent = [{ customer_id: 'c1', sent_at: new Date().toISOString() }] }, /already had one/],
    ['the daily limit', () => { recent = Array.from({ length: COMEBACK_DAILY_LIMIT }, (_, i) => ({ customer_id: `x${i}`, sent_at: new Date().toISOString() })) }, /gone out today/],
    ['a Zoho block', () => { blocks = [{ sent_at: new Date().toISOString(), error_message: 'Unusual sending activity detected' }] }, /paused/],
  ])('refuses for %s', async (_name, arrange, message) => {
    arrange()
    expect(await sendComeback('c1', 'Hello', 'A new case?')).toMatch(message)
    expect(sendEmailMock).not.toHaveBeenCalled()
    expect(inserts).toHaveLength(0)
  })

  it('records a failed send', async () => {
    sendEmailMock.mockRejectedValue(new Error('Zoho said no'))
    expect(await sendComeback('c1', 'Hello', 'A new case?')).toMatch(/wasn't sent/)
    expect(inserts).toEqual([expect.objectContaining({ status: 'failed', error_message: 'Zoho said no' })])
  })
})
