import { describe, it, expect } from 'vitest'
import { isCronRequest } from './cronSecret'

function request(authorization?: string): Request {
  return new Request('https://example.com/api/cron/blanxer', {
    method: 'POST',
    headers: authorization ? { authorization } : {},
  })
}

describe('isCronRequest', () => {
  it('accepts the right bearer secret', () => {
    expect(isCronRequest(request('Bearer s3cret-value'), 's3cret-value')).toBe(true)
  })

  it('refuses a wrong, partial or missing secret', () => {
    expect(isCronRequest(request('Bearer wrong-value'), 's3cret-value')).toBe(false)
    expect(isCronRequest(request('Bearer s3cret'), 's3cret-value')).toBe(false)
    expect(isCronRequest(request('s3cret-value'), 's3cret-value')).toBe(false)
    expect(isCronRequest(request(), 's3cret-value')).toBe(false)
  })

  it('refuses everything when no secret is configured', () => {
    expect(isCronRequest(request('Bearer '), '')).toBe(false)
    expect(isCronRequest(request('Bearer undefined'), undefined)).toBe(false)
  })
})
