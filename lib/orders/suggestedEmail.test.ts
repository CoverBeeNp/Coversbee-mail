import { describe, expect, it } from 'vitest'
import { suggestedEmail } from './suggestedEmail'

describe('suggestedEmail', () => {
  it('offers the current status first when the customer was never told', () => {
    expect(suggestedEmail('dispatched', 'Shipped', [], true)).toBe('dispatched')
    expect(suggestedEmail('delivered', 'Delivered', ['dispatched'], true)).toBe('delivered')
  })
  it('offers the next step once the current one is sent', () => {
    expect(suggestedEmail('dispatched', 'Shipped', ['dispatched'], true)).toBe('out_for_delivery')
  })
  it('skips the Received email', () => {
    expect(suggestedEmail('received', 'Pending', [], true)).toBe('dispatched')
  })
  it('does not bring up old news on an old order', () => {
    expect(suggestedEmail('delivered', 'Delivered', [], false)).toBeNull()
  })
  it('offers nothing when everything is sent, or the order came back', () => {
    expect(suggestedEmail('delivered', 'Delivered', ['delivered'], true)).toBeNull()
    expect(suggestedEmail('cancelled', 'Returned', [], true)).toBeNull()
  })
})
