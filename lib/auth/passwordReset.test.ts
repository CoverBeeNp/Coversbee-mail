/* eslint-disable @typescript-eslint/no-explicit-any -- fake Supabase clients */
import { describe, it, expect, vi, beforeEach } from 'vitest'

const sendEmailMock = vi.fn()
vi.mock('@/lib/zoho/client', () => ({ sendEmail: (...args: any[]) => sendEmailMock(...args) }))

const {
  requestPasswordReset, completePasswordReset, InvalidResetLinkError, isRecentlySent, renderPasswordResetEmail, resetPageUrl,
} = await import('./passwordReset')

const NOW = new Date('2026-12-03T10:00:00Z')

function fakeService(users: any[], { generateError = null as any } = {}) {
  const generateLink = vi.fn(async () =>
    generateError ? { data: null, error: generateError } : { data: { properties: { hashed_token: 'abc+/=' } }, error: null })
  const updateUserById = vi.fn(async () => ({ data: {}, error: null }))
  return {
    client: { auth: { admin: { listUsers: async () => ({ data: { users }, error: null }), generateLink, updateUserById } } } as any,
    generateLink,
    updateUserById,
  }
}

describe('requestPasswordReset', () => {
  beforeEach(() => {
    sendEmailMock.mockReset()
    sendEmailMock.mockResolvedValue({ messageId: '1' })
  })

  it('emails a reset link to a staff account, matching the email case-insensitively', async () => {
    const { client, generateLink } = fakeService([{ id: 'u1', email: 'staff@example.com' }])
    expect(await requestPasswordReset(client, '  Staff@Example.com ', NOW)).toBe('sent')
    expect(generateLink).toHaveBeenCalledWith({ type: 'recovery', email: 'staff@example.com' })
    const [, message] = sendEmailMock.mock.calls[0]
    expect(message.to).toBe('staff@example.com')
    expect(message.htmlBody).toContain('/reset-password?token_hash=abc%2B%2F%3D')
  })

  it('sends nothing for an unknown email', async () => {
    const { client, generateLink } = fakeService([{ id: 'u1', email: 'staff@example.com' }])
    expect(await requestPasswordReset(client, 'someone@else.com', NOW)).toBe('no_account')
    expect(generateLink).not.toHaveBeenCalled()
    expect(sendEmailMock).not.toHaveBeenCalled()
  })

  it('sends nothing when a link went out in the last 5 minutes', async () => {
    const { client, generateLink } = fakeService([{ id: 'u1', email: 'staff@example.com', recovery_sent_at: '2026-12-03T09:58:00Z' }])
    expect(await requestPasswordReset(client, 'staff@example.com', NOW)).toBe('throttled')
    expect(generateLink).not.toHaveBeenCalled()
  })

  it('throws when Supabase cannot make the link', async () => {
    const { client } = fakeService([{ id: 'u1', email: 'staff@example.com' }], { generateError: { message: 'boom' } })
    await expect(requestPasswordReset(client, 'staff@example.com', NOW)).rejects.toThrow('boom')
    expect(sendEmailMock).not.toHaveBeenCalled()
  })
})

describe('isRecentlySent', () => {
  it('is false with no earlier link or one older than 5 minutes', () => {
    expect(isRecentlySent(null, NOW)).toBe(false)
    expect(isRecentlySent('2026-12-03T09:54:59Z', NOW)).toBe(false)
    expect(isRecentlySent('2026-12-03T09:55:01Z', NOW)).toBe(true)
  })
})

describe('renderPasswordResetEmail', () => {
  it('escapes the link and has no unsubscribe footer', () => {
    const { html, subject } = renderPasswordResetEmail(resetPageUrl('a"b'))
    expect(subject).toContain('Reset')
    expect(html).toContain('token_hash=a%22b')
    expect(html).not.toContain('nsubscribe')
  })
})

describe('completePasswordReset', () => {
  it('verifies the token then sets the password on that user', async () => {
    const { client, updateUserById } = fakeService([])
    const anon = { auth: { verifyOtp: vi.fn(async () => ({ data: { user: { id: 'u1' } }, error: null })) } } as any
    await completePasswordReset(client, 'tok', 'new-password', anon)
    expect(anon.auth.verifyOtp).toHaveBeenCalledWith({ type: 'recovery', token_hash: 'tok' })
    expect(updateUserById).toHaveBeenCalledWith('u1', { password: 'new-password' })
  })

  it('rejects an expired or used token without changing anything', async () => {
    const { client, updateUserById } = fakeService([])
    const anon = { auth: { verifyOtp: async () => ({ data: { user: null }, error: { message: 'expired' } }) } } as any
    await expect(completePasswordReset(client, 'tok', 'new-password', anon)).rejects.toBeInstanceOf(InvalidResetLinkError)
    expect(updateUserById).not.toHaveBeenCalled()
  })
})
