/* eslint-disable @typescript-eslint/no-explicit-any -- request casts */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { NextRequest } from 'next/server'

const calls: any[][] = []
let outcome: string | Error = 'sent'
vi.mock('@/lib/supabase/server', () => ({ createServiceClient: () => ({}) }))
vi.mock('@/lib/auth/passwordReset', () => ({
  requestPasswordReset: async (...a: any[]) => { calls.push(a); if (outcome instanceof Error) throw outcome; return outcome },
}))

const { POST } = await import('./route')
const req = (body: unknown) => ({ json: async () => body }) as unknown as NextRequest

describe('POST /api/auth/forgot-password', () => {
  beforeEach(() => { calls.length = 0; outcome = 'sent' })

  it.each(['sent', 'no_account', 'throttled'])('answers the same way when the outcome is %s', async (result) => {
    outcome = result
    const res = await POST(req({ email: 'a@b.com' }))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true })
  })

  it('rejects a missing email', async () => {
    const res = await POST(req({}))
    expect(res.status).toBe(400)
    expect(calls).toEqual([])
  })

  it('reports a failed send', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    outcome = new Error('zoho down')
    const res = await POST(req({ email: 'a@b.com' }))
    expect(res.status).toBe(500)
  })
})
