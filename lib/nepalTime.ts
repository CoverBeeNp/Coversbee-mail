// The business runs on Nepal time (UTC+5:45, no summer time), while servers
// run on UTC. Every day, month and deadline in the app goes through here.
export const NEPAL_OFFSET_MS = (5 * 60 + 45) * 60 * 1000

function shifted(at: Date): string {
  return new Date(at.getTime() + NEPAL_OFFSET_MS).toISOString()
}

export function nepalToday(now: Date): string {
  return shifted(now).slice(0, 10)
}

// The Nepal day of a time. A date with no time, such as an expense date, is
// already a day and stays as it is.
export function nepalDay(value: string): string {
  return value.length <= 10 ? value : nepalToday(new Date(value))
}

export function nepalMonth(value: string): string {
  return nepalDay(value).slice(0, 7)
}

// For a date and time field, both ways: '2026-12-27T14:30' means that time in Nepal.
export function toNepalInput(at: Date): string {
  return shifted(at).slice(0, 16)
}

export function fromNepalInput(value: string): string {
  return new Date(`${value.slice(0, 16)}:00+05:45`).toISOString()
}

// The moment a Nepal day begins, some days after `at`.
export function nepalMidnight(at: Date, daysOn: number): Date {
  const day = Date.parse(`${nepalToday(at)}T00:00:00Z`)
  return new Date(day + daysOn * 24 * 60 * 60 * 1000 - NEPAL_OFFSET_MS)
}

// The last day before a midnight, which is how people read a deadline.
export function lastDay(endsAt: string): string {
  return nepalToday(new Date(Date.parse(endsAt) - 1))
}
