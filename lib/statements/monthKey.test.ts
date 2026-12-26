import { describe, it, expect } from 'vitest'
import { lastDayOf, nextMonthKey, previousMonthKey } from './monthKey'

describe('previousMonthKey', () => {
  it('returns the prior month within the same year', () => {
    expect(previousMonthKey('2026-03')).toBe('2026-02')
  })

  it('rolls back across a year boundary', () => {
    expect(previousMonthKey('2026-01')).toBe('2025-12')
  })
})

describe('nextMonthKey and lastDayOf', () => {
  it('step over a year and know short months', () => {
    expect(nextMonthKey('2025-12')).toBe('2026-01')
    expect(lastDayOf('2026-02')).toBe('2026-02-28')
    expect(lastDayOf('2026-12')).toBe('2026-12-31')
  })
})
