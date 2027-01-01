import { describe, expect, it } from 'vitest'
import { addDays, formatNepali, nepaliMonthsFrom, toNepali } from './nepaliCalendar'

describe('toNepali', () => {
  it.each([
    ['2026-04-14', 2083, 1, 1],
    ['2027-01-01', 2083, 9, 17],
    ['2027-01-15', 2083, 10, 1],
    ['2027-02-14', 2083, 11, 2],
    ['2027-03-21', 2083, 12, 7],
    ['2027-04-13', 2083, 12, 30],
    ['2027-04-14', 2084, 1, 1],
    ['2027-10-10', 2084, 6, 24],
    ['2028-03-10', 2084, 11, 27],
    ['2028-04-13', 2085, 1, 1],
  ])('%s', (day, year, month, date) => expect(toNepali(day)).toEqual({ year, month, day: date }))

  it('is null outside the years checked', () => {
    expect(toNepali('2026-04-13')).toBeNull()
    expect(toNepali('2029-04-13')).toMatchObject({ year: 2085, month: 12, day: 30 })
    expect(toNepali('2029-04-14')).toBeNull()
  })

  it('names the day', () => expect(formatNepali({ year: 2083, month: 9, day: 17 })).toBe('17 Poush'))
})

describe('nepaliMonthsFrom', () => {
  it('starts with the current month, and each follows the last', () => {
    const months = nepaliMonthsFrom('2027-01-01')
    expect(months[0]).toEqual({ year: 2083, month: 9, name: 'Poush', firstDay: '2026-12-16', length: 30 })
    expect(months.length).toBe(4 + 12 + 12)
    for (const [i, month] of months.slice(1).entries()) expect(month.firstDay).toBe(addDays(months[i].firstDay, months[i].length))
  })
})
