/* eslint-disable @typescript-eslint/no-explicit-any -- request casts */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { NextRequest } from 'next/server'

class InvalidResetLinkError extends Error {}
const calls: any[][] = []
let outcome: Error | null = null
vi.mock('@/lib/supabase/server', () => ({ createServiceClient: () => ({}) }))
vi.mock('@/lib/auth/passwordReset', () => ({
  completePasswordReset: async (...a: any[]) => { calls.push(a); if (outcome) throw outcome },
  InvalidResetLinkError,
  MIN_PASSWORD_LENGTH: 8,
}))

const { POST } = await import('./route')
const req = (body: unknown) => ({ json: async () => body }) as unknown as NextRequest

describe('POST /api/auth/reset-password', () => {
  beforeEach(() => { calls.length = 0; outcome = null })

  it('changes the password', async () => {
    const res = await POST(req({ tokenHash: 'tok', password: 'long-enough' }))
    expect(res.status).toBe(200)
    expect(calls).toEqual([[{}, 'tok', 'long-enough']])
  })

  it('refuses a short password before touching the token', async () => {
    const res = await POST(req({ tokenHash: 'tok', password: 'short' }))
    expect(res.status).toBe(400)
    expect(calls).toEqual([])
  })

  it('says when the link has expired', async () => {
    outcome = new InvalidResetLinkError('expired')
    const res = await POST(req({ tokenHash: 'tok', password: 'long-enough' }))
    expect(res.status).toBe(400)
    expect((await res.json()).error).toContain('expired')
  })
})
