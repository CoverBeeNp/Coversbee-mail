import { describe, expect, it } from 'vitest'
import { openFailures } from './failedEmails'

const row = (id: string, status: string, hour: number, template = 'cancelled', order = 'o1') => ({
  id, order_id: order, template_used: template, status, sent_at: `2026-12-20T${String(hour).padStart(2, '0')}:00:00Z`,
})

describe('openFailures', () => {
  it('drops a failure once the same email has gone out', () => {
    expect(openFailures([row('a', 'failed', 1), row('b', 'sent', 2)])).toEqual([])
  })
  it('keeps one that failed after an earlier send, or whose other email was sent', () => {
    expect(openFailures([row('a', 'sent', 1), row('b', 'failed', 2)]).map((r) => r.id)).toEqual(['b'])
    expect(openFailures([row('a', 'failed', 1), row('b', 'sent', 2, 'delivered')]).map((r) => r.id)).toEqual(['a'])
  })
  it('ignores emails the app no longer sends', () => {
    expect(openFailures([row('a', 'failed', 1, 'dispatched')])).toEqual([])
  })
  it('counts repeated failures of one email once, keeping the latest', () => {
    expect(openFailures([row('a', 'failed', 1), row('b', 'failed', 3), row('c', 'failed', 2, 'cancelled', 'o2')]).map((r) => r.id)).toEqual(['b', 'c'])
  })
})
