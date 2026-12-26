import { describe, it, expect } from 'vitest'
import { DAILY_METRIC_COLUMNS, dailyMetricsCsv, dailySummaries, monthlyFromDaily, nepalMonthStart, monthToDate, type DailyMetric } from './dailyMetrics'

function row(overrides: Partial<DailyMetric>): DailyMetric {
  const base = Object.fromEntries(DAILY_METRIC_COLUMNS.map((c) => [c, 0])) as unknown as DailyMetric
  return { ...base, ...overrides }
}

describe('dailyMetricsCsv', () => {
  it('writes a header and one line per day, in column order', () => {
    const csv = dailyMetricsCsv([row({ day: '2026-12-01', orders: 3, revenue: 4500 })])
    const [header, line] = csv.split('\r\n')
    expect(header).toBe(DAILY_METRIC_COLUMNS.join(','))
    expect(line.split(',').slice(0, 5)).toEqual(['2026-12-01', '3', '0', '0', '4500'])
  })

  it('leaves a missing average order value blank', () => {
    const csv = dailyMetricsCsv([row({ day: '2026-12-02', average_order_value: null })])
    const values = csv.split('\r\n')[1].split(',')
    expect(values[DAILY_METRIC_COLUMNS.indexOf('average_order_value')]).toBe('')
  })
})

describe('monthlyFromDaily', () => {
  it('sums days into months and leaves out days with no orders or expenses', () => {
    const months = monthlyFromDaily([
      { day: '2026-11-30', orders: 2, cancelled_orders: 0, returned_orders: 0, revenue: 3000, expenses: 500, units: 3 },
      { day: '2026-12-01', orders: 0, cancelled_orders: 0, returned_orders: 0, revenue: 0, expenses: 0, units: 0 },
      { day: '2026-12-02', orders: 1, cancelled_orders: 0, returned_orders: 0, revenue: 1000, expenses: 0, units: 1 },
      { day: '2026-12-03', orders: 0, cancelled_orders: 0, returned_orders: 0, revenue: 0, expenses: 200, units: 0 },
    ])
    expect(months).toEqual([
      { month: '2026-11', revenue: 3000, expenses: 500, profit: 2500, unitsSold: 3 },
      { month: '2026-12', revenue: 1000, expenses: 200, profit: 800, unitsSold: 1 },
    ])
  })

  it('keeps a month whose only orders were cancelled, as the old monthly summary did', () => {
    const months = monthlyFromDaily([
      { day: '2026-10-05', orders: 0, cancelled_orders: 1, returned_orders: 0, revenue: 0, expenses: 0, units: 0 },
    ])
    expect(months).toEqual([{ month: '2026-10', revenue: 0, expenses: 0, profit: 0, unitsSold: 0 }])
  })
})

describe('nepalMonthStart', () => {
  it('uses the Nepal calendar, which is ahead of UTC', () => {
    // 19:00 UTC on Nov 30 is 00:45 on Dec 1 in Nepal.
    expect(nepalMonthStart(new Date('2026-11-30T19:00:00Z'))).toBe('2026-12-01')
    expect(nepalMonthStart(new Date('2026-11-30T17:00:00Z'))).toBe('2026-11-01')
  })
})

describe('monthToDate', () => {
  const row = (day: string, revenue: number) => ({ day, orders: 1, cancelled_orders: 0, returned_orders: 0, revenue, expenses: 100, units: 1 })

  it('adds up only the current Nepal month', () => {
    const now = new Date('2026-12-25T06:00:00Z')
    expect(monthToDate([row('2026-11-30', 5000), row('2026-12-01', 1000), row('2026-12-24', 2000)], now)).toEqual({
      month: '2026-12', revenue: 3000, expenses: 200, profit: 2800, unitsSold: 2,
    })
  })

  it('starts a new month at zero', () => {
    expect(monthToDate([row('2026-11-30', 5000)], new Date('2026-12-01T06:00:00Z'))).toEqual({
      month: '2026-12', revenue: 0, expenses: 0, profit: 0, unitsSold: 0,
    })
  })
})

describe('dailySummaries', () => {
  it('keeps quiet days, in date order', () => {
    expect(dailySummaries([row({ day: '2026-12-02' }), row({ day: '2026-12-01', revenue: 900, expenses: 400, units: 1 })])).toEqual([
      { month: '2026-12-01', revenue: 900, expenses: 400, profit: 500, unitsSold: 1 },
      { month: '2026-12-02', revenue: 0, expenses: 0, profit: 0, unitsSold: 0 },
    ])
  })
})
