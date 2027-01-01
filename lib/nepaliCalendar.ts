// Nepali (Bikram Sambat) dates. Month lengths follow no formula, so they come
// from a table. Checked 2027-01-01 against Hamro Patro's calendar (Falgun 2083
// to Baishakh 2085), nepalicalendar.rat32.com and the medic/bikram-sambat
// library. Add a year only after checking it on Hamro Patro.
export const NEPALI_MONTHS = ['Baishakh', 'Jestha', 'Asar', 'Shrawan', 'Bhadra', 'Ashoj', 'Kartik', 'Mangsir', 'Poush', 'Magh', 'Falgun', 'Chaitra']

const YEARS: Record<number, { firstDay: string; months: number[] }> = {
  2083: { firstDay: '2026-04-14', months: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30] },
  2084: { firstDay: '2027-04-14', months: [31, 31, 32, 31, 31, 30, 30, 30, 29, 30, 30, 30] },
  2085: { firstDay: '2028-04-13', months: [31, 32, 31, 32, 30, 31, 30, 30, 29, 30, 30, 30] },
}

const DAY_MS = 86_400_000

// month is 1 to 12.
export type NepaliDate = { year: number; month: number; day: number }

export function addDays(day: string, count: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + count * DAY_MS).toISOString().slice(0, 10)
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS)
}

// Null outside the years in the table.
export function toNepali(day: string): NepaliDate | null {
  for (const [year, { firstDay, months }] of Object.entries(YEARS)) {
    let left = daysBetween(firstDay, day)
    if (left < 0) continue
    for (const [i, length] of months.entries()) {
      if (left < length) return { year: Number(year), month: i + 1, day: left + 1 }
      left -= length
    }
  }
  return null
}

export type NepaliMonth = { year: number; month: number; name: string; firstDay: string; length: number }

// Every month in the table that hasn't ended before `day`, in order.
export function nepaliMonthsFrom(day: string): NepaliMonth[] {
  return Object.entries(YEARS)
    .flatMap(([year, { firstDay, months }]) => {
      let start = firstDay
      return months.map((length, i) => {
        const month = { year: Number(year), month: i + 1, name: NEPALI_MONTHS[i], firstDay: start, length }
        start = addDays(start, length)
        return month
      })
    })
    .filter((month) => addDays(month.firstDay, month.length) > day)
}

export function formatNepali(date: NepaliDate): string {
  return `${date.day} ${NEPALI_MONTHS[date.month - 1]}`
}
