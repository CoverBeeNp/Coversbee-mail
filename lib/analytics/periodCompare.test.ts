import { describe, expect, it } from 'vitest'
import { changePercent, monthPace, periodTotals, previousRange } from './periodCompare'

describe('previousRange', () => {
  it('compares part of a month with the same days of the month before', () => {
    expect(previousRange({ from: '2026-12-01', to: '2026-12-25' })).toEqual({ from: '2026-11-01', to: '2026-11-25' })
  })
  it('compares a whole month with the whole month before, whatever their lengths', () => {
    expect(previousRange({ from: '2026-02-01', to: '2026-02-28' })).toEqual({ from: '2026-01-01', to: '2026-01-31' })
  })
  it('keeps to the shorter month', () => {
    expect(previousRange({ from: '2026-03-01', to: '2026-03-30' })).toEqual({ from: '2026-02-01', to: '2026-02-28' })
  })
  it('goes back by several months across a year end', () => {
    expect(previousRange({ from: '2026-01-01', to: '2026-03-10' })).toEqual({ from: '2025-10-01', to: '2025-12-10' })
  })
  it('uses the days just before for any other range', () => {
    expect(previousRange({ from: '2026-12-10', to: '2026-12-16' })).toEqual({ from: '2026-12-03', to: '2026-12-09' })
  })
})

const row = (day: string, revenue: number, expenses = 0) => ({ day, revenue, expenses, orders: 1, units: 2 })

describe('periodTotals and changePercent', () => {
  it('adds up only the days inside, ends included', () => {
    const rows = [row('2026-11-30', 5), row('2026-12-01', 100, 40), row('2026-12-02', 50), row('2026-12-03', 9)]
    expect(periodTotals(rows, { from: '2026-12-01', to: '2026-12-02' })).toEqual({ orders: 2, revenue: 150, expenses: 40, profit: 110, units: 4 })
  })
  it('has no change to show when there was nothing before', () => {
    expect(changePercent(150, 100)).toBe(50)
    expect(changePercent(150, 0)).toBeNull()
  })
})

describe('monthPace', () => {
  const rows = [row('2026-11-01', 10), row('2026-11-02', 20), row('2026-11-30', 70), row('2026-12-01', 40), row('2026-12-02', 5)]
  it('adds up each month day by day and stops this month at today', () => {
    const pace = monthPace(rows, '2026-12-02')
    expect(pace).toMatchObject({ soFar: 45, lastByNow: 30, lastTotal: 100, today: 2 })
    expect(pace.days).toHaveLength(31)
    expect(pace.days[2]).toEqual({ day: 3, thisMonth: null, lastMonth: 30 })
    expect(pace.days[30]).toEqual({ day: 31, thisMonth: null, lastMonth: null })
  })
  it('compares the 31st with the whole of a shorter month', () => {
    expect(monthPace(rows, '2026-12-31').lastByNow).toBe(100)
  })
})
