import { describe, expect, it } from 'vitest'
import { pausedUntil } from '@/lib/zoho/block'
import { emailHealth, failureReason, type HealthLog } from './health'

const BLOCK = 'Unable to send message;Reason:550 5.4.6 Unusual sending activity detected.'
const email = (order_id: string, status: string, error_message: string | null = null): HealthLog => ({ order_id, type: 'transactional', template_used: 'delivered', status, sent_at: '2026-12-26T10:00:00Z', error_message })
const order = (id: string, status: string, hasEmail = true, blanxer_status = 'Delivered') => ({ id, status, hasEmail, blanxer_status })

describe('emailHealth', () => {
  it('counts who was told about a finished order', () => {
    const health = emailHealth(
      [email('a', 'sent'), email('b', 'failed', BLOCK), email('c', 'failed', 'Customer has no email on file'), email('c', 'failed', 'Customer has no email on file')],
      [order('a', 'delivered'), order('b', 'delivered'), order('c', 'delivered', false), order('d', 'dispatched'), order('e', 'cancelled', true, 'Returned')]
    )
    expect(health).toMatchObject({ sent: 1, failed: 3, told: 1, waiting: 1, noAddress: 1 })
    expect(health.reasons).toEqual([{ reason: 'No email address for the customer', count: 2 }, { reason: 'Zoho paused sending', count: 1 }])
  })
  it('names the other reasons', () => {
    expect(failureReason('invalid_client')).toMatch(/reconnecting/)
    expect(failureReason('550 no such user')).toMatch(/refused/)
  })
})

describe('pausedUntil', () => {
  const now = new Date('2026-12-26T10:30:00Z')
  it('pauses for an hour after the latest block only', () => {
    expect(pausedUntil([email('a', 'failed', BLOCK)], now)?.toISOString()).toBe('2026-12-26T11:00:00.000Z')
    expect(pausedUntil([email('a', 'failed', 'Customer has no email on file')], now)).toBeNull()
    expect(pausedUntil([email('a', 'failed', BLOCK)], new Date('2026-12-26T11:00:01Z'))).toBeNull()
  })
})
