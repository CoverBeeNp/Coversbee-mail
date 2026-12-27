import { describe, expect, it } from 'vitest'
import { targetPace } from './targetPace'

describe('targetPace', () => {
  it('spreads what is left over the days left, today included', () => {
    const pace = targetPace(310000, 200000, '2026-12-25')
    expect(pace).toMatchObject({ remaining: 110000, daysLeft: 7, expected: 240000, state: 'behind', averagePerDay: 8000 })
    expect(pace.perDay).toBeCloseTo(110000 / 7)
    expect(pace.percent).toBeCloseTo(64.5, 1)
  })
  it('is on pace on the 1st, before any sale', () => {
    expect(targetPace(300000, 0, '2026-11-01')).toMatchObject({ state: 'on_pace', expected: 0, daysLeft: 30, perDay: 10000 })
  })
  it('leaves one day on the last of the month, in a leap February too', () => {
    expect(targetPace(1000, 400, '2028-02-29')).toMatchObject({ daysLeft: 1, perDay: 600 })
  })
  it('says when the target is reached', () => {
    expect(targetPace(1000, 1200, '2026-12-10')).toMatchObject({ state: 'reached', remaining: 0, perDay: 0, percent: 120 })
  })
})
