import { describe, it, expect } from 'vitest'
import { DAILY_METRIC_COLUMNS, dailyMetricsCsv, type DailyMetric } from './dailyMetrics'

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
