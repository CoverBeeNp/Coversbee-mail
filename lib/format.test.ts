import { describe, it, expect } from 'vitest'
import { formatAmount, formatPercent, formatDate, formatDays, formatUsd, formatCount, formatMonth, formatNepalTime, formatRupees, formatShort, formatPeriod } from './format'

describe('formatAmount', () => {
  it('shows no decimals for a whole number', () => {
    expect(formatAmount(123213)).toBe('123,213')
  })

  it('rounds to one decimal place', () => {
    expect(formatAmount(103638.456)).toBe('103,638.5')
  })

  it('keeps a negative sign', () => {
    expect(formatAmount(-211130.11)).toBe('-211,130.1')
  })
})

describe('formatPercent', () => {
  it('formats with one decimal place and a trailing percent sign', () => {
    expect(formatPercent(74.5)).toBe('74.5%')
  })

  it('rounds to one decimal place', () => {
    expect(formatPercent(-27.638)).toBe('-27.6%')
  })
})

describe('formatDate', () => {
  it('shows one date format, by the day in Nepal', () => {
    expect(formatDate('2026-10-31')).toBe('Oct 31, 2026')
    expect(formatDate('2026-10-31T18:14:00.000Z')).toBe('Oct 31, 2026')
    expect(formatDate('2026-10-31T23:30:00.000Z')).toBe('Nov 1, 2026')
  })
})

describe('formatDays', () => {
  it('shows one decimal, and a dash when nothing has been measured', () => {
    expect(formatDays(1.87)).toBe('1.9 days')
    expect(formatDays(null)).toBe('—')
  })
})

describe('formatUsd', () => {
  it('shows dollars with two decimal places', () => {
    expect(formatUsd(814.06)).toBe('$814.06')
    expect(formatUsd(0.1)).toBe('$0.10')
    expect(formatUsd(1234.5)).toBe('$1,234.50')
  })
})

describe('formatCount', () => {
  it('rounds to a whole number with separators', () => {
    expect(formatCount(3462571.4)).toBe('3,462,571')
  })
})

describe('formatRupees', () => {
  it('puts the minus sign before the currency', () => {
    expect(formatRupees(1200)).toBe('Rs 1,200')
    expect(formatRupees(-450.5)).toBe('-Rs 450.5')
  })
})

describe('chart labels', () => {
  it('shortens thousands and months', () => {
    expect([0, 950, 60000, 97500, -30000].map(formatShort)).toEqual(['0', '950', '60k', '97.5k', '-30k'])
    expect(formatMonth('2026-07')).toBe('Jul 26')
  })
})

describe('formatNepalTime', () => {
  it('reads in Nepal time whatever the server clock is', () => {
    expect(formatNepalTime('2026-12-25T19:00:00Z')).toBe('Dec 26, 12:45 AM')
  })
})

describe('formatPeriod', () => {
  it('names a month or a day', () => {
    expect(formatPeriod('2026-07')).toBe('Jul 26')
    expect(formatPeriod('2026-07-03')).toBe('Jul 3')
  })
})
