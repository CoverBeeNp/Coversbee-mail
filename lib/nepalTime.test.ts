import { describe, expect, it } from 'vitest'
import { fromNepalInput, nepalDay, nepalMidnight, nepalMonth, nepalToday, toNepalInput } from './nepalTime'

describe('nepal time', () => {
  it('puts the small hours of a Nepal morning on the right day and month', () => {
    expect(nepalDay('2026-11-30T18:14:59Z')).toBe('2026-11-30')
    expect(nepalDay('2026-11-30T18:15:00Z')).toBe('2026-12-01')
    expect(nepalMonth('2026-11-30T20:00:00+00:00')).toBe('2026-12')
    expect(nepalToday(new Date('2026-12-31T19:00:00Z'))).toBe('2027-01-01')
  })
  it('leaves a plain date alone', () => expect(nepalDay('2026-11-30')).toBe('2026-11-30'))
  it('reads a date and time field as Nepal time', () => {
    expect(fromNepalInput('2026-12-27T00:30')).toBe('2026-12-26T18:45:00.000Z')
    expect(toNepalInput(new Date('2026-12-26T18:45:00Z'))).toBe('2026-12-27T00:30')
  })
  it('finds a Nepal midnight', () => expect(nepalMidnight(new Date('2026-12-26T18:45:00Z'), 1).toISOString()).toBe('2026-12-27T18:15:00.000Z'))
})
