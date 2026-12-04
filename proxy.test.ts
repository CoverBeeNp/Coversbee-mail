import { describe, it, expect } from 'vitest'
import { config, PUBLIC_PATHS } from './proxy'

describe('proxy matcher', () => {
  it('covers the finance pages', () => {
    expect(config.matcher).toContain('/finance/:path*')
  })

  it('leaves the password reset endpoints public for people who cannot log in', () => {
    expect(PUBLIC_PATHS).toEqual(expect.arrayContaining(['/api/auth/forgot-password', '/api/auth/reset-password']))
  })

  it('keeps the reset pages outside the matcher', () => {
    expect(config.matcher.some((m) => m.startsWith('/forgot-password') || m.startsWith('/reset-password'))).toBe(false)
  })
})
