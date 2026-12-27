import { describe, expect, it } from 'vitest'
import { suggestedEmail } from './suggestedEmail'

describe('suggestedEmail', () => {
  it('offers the email for an order that has ended', () => {
    expect(suggestedEmail('delivered', 'Delivered', [], true)).toBe('delivered')
    expect(suggestedEmail('cancelled', 'Cancelled', [], true)).toBe('cancelled')
  })
  it('offers nothing while the order is on its way', () => {
    expect(suggestedEmail('received', 'Pending', [], true)).toBeNull()
    expect(suggestedEmail('dispatched', 'Shipped', [], true)).toBeNull()
    expect(suggestedEmail('out_for_delivery', 'Delivery_Today', [], true)).toBeNull()
  })
  it('offers nothing when it is sent, old, or the order came back', () => {
    expect(suggestedEmail('delivered', 'Delivered', ['delivered'], true)).toBeNull()
    expect(suggestedEmail('delivered', 'Delivered', [], false)).toBeNull()
    expect(suggestedEmail('cancelled', 'Returned', [], true)).toBeNull()
  })
})
