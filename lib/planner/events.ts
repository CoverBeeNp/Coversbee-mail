import { addDays, daysBetween, toNepali } from '@/lib/nepaliCalendar'

// Days as YYYY-MM-DD. A one-day event ends on the day it starts.
export type PlannerEvent = {
  id: string
  name: string
  startsOn: string
  endsOn: string
  toConfirm: boolean
  note: string | null
  skipped: boolean
  addedByStaff: boolean
}

// An offer should start this long before the event.
export const OFFER_LEAD_DAYS = 14
// Today asks for an offer this long before one.
export const REMIND_DAYS = 21
// How far ahead the strip looks.
export const SEASON_DAYS = 110
// With fewer days of events than this left, the page asks for more dates.
export const DATES_LEFT_DAYS = 90

export function startOfferBy(event: PlannerEvent): string {
  return addDays(event.startsOn, -OFFER_LEAD_DAYS)
}

// Hamro Patro's page for the Nepali month of a day. It is where the store
// checks festival days, which it publishes a year at a time.
export function hamroPatroUrl(day: string): string {
  const nepali = toNepali(day)
  return `https://www.hamropatro.com/en${nepali ? `/calendar/${nepali.year}/${nepali.month}` : ''}`
}

export function eventAnchor(id: string): string {
  return `event-${id}`
}

// Events not over yet, soonest first.
export function comingUp(events: PlannerEvent[], today: string): PlannerEvent[] {
  return events.filter((event) => event.endsOn >= today).sort((a, b) => a.startsOn.localeCompare(b.startsOn) || a.name.localeCompare(b.name))
}

export function needsMoreDates(events: PlannerEvent[], today: string): boolean {
  const last = events.reduce((max, event) => (event.startsOn > max ? event.startsOn : max), '')
  return !last || daysBetween(today, last) < DATES_LEFT_DAYS
}

// 'today', 'tomorrow', 'in 12 days', or 'on now' for one already started.
export function daysAway(event: PlannerEvent, today: string): string {
  const days = daysBetween(today, event.startsOn)
  return days < 0 ? 'on now' : days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`
}
