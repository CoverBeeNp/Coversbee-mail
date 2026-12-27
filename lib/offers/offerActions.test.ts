/* eslint-disable @typescript-eslint/no-explicit-any -- mock supabase for tests */
import { beforeEach, describe, expect, it, vi } from 'vitest'

let offer: any
let changed: any[]
const updates: any[] = []

vi.mock('@/lib/auth/requireUser', () => ({ requireUser: async () => ({ id: 'u1' }) }))
vi.mock('@/lib/supabase/server', () => ({
  createServiceClient: () => ({
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: offer, error: null }) }) }),
      update: (values: any) => {
        updates.push(values)
        return { eq: () => ({ is: () => ({ gt: () => ({ select: async () => ({ data: changed, error: null }) }) }) }) }
      },
    }),
  }),
}))

import { setCodeUsed } from './offerActions'

describe('setCodeUsed', () => {
  beforeEach(() => {
    offer = { used_at: null, expires_at: '2999-01-01T18:15:00Z', orders: { blanxer_status: 'Delivered' } }
    changed = [{ id: 'f1' }]
    updates.length = 0
  })

  it('marks a good code used', async () => {
    expect(await setCodeUsed('f1', true)).toBeNull()
    expect(updates).toHaveLength(1)
  })

  it.each(['Returned', 'Cancelled'])('refuses the code of a %s order', async (blanxer_status) => {
    offer.orders = { blanxer_status }
    expect(await setCodeUsed('f1', true)).toMatch(/is cancelled/)
    expect(updates).toHaveLength(0)
  })

  it('names the last day in Nepal of an ended code, and when a used one was used', async () => {
    changed = []
    offer.expires_at = '2026-01-10T18:15:00Z'
    expect(await setCodeUsed('f1', true)).toBe('This code ended on Jan 10, 2026.')
    offer.used_at = '2026-01-05T06:00:00Z'
    expect(await setCodeUsed('f1', true)).toBe('This code was already used on Jan 5, 2026.')
  })
})
