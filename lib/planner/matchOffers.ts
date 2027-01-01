import type { BlanxerOffer } from '@/lib/blanxer/offers'
import { addDays, daysBetween } from '@/lib/nepaliCalendar'
import { REMIND_DAYS, comingUp, type PlannerEvent } from './events'

// An offer belongs to an event when it runs at some point from this long
// before the event up to its last day.
export const MATCH_DAYS = 21

// Most telling first: what is on now, then what is coming, then what is over.
const RANK: Partial<Record<BlanxerOffer['state'], number>> = { running: 0, scheduled: 1, ended: 2 }

function gap(event: PlannerEvent, day: string): number {
  return day < event.startsOn ? daysBetween(day, event.startsOn) : day > event.endsOn ? daysBetween(event.endsOn, day) : 0
}

// Each event's offer. One that is on during several events counts for each, so
// one campaign can cover a busy fortnight. Otherwise it goes to the event
// nearest its end. Drafts, paused and cancelled ones don't count, and neither does one with
// no end, which isn't for any event.
export function matchOffers(events: PlannerEvent[], offers: BlanxerOffer[]): Map<string, BlanxerOffer> {
  const matched = new Map<string, BlanxerOffer>()
  for (const offer of offers) {
    const { startsOn, endsOn } = offer
    const rank = RANK[offer.state]
    if (rank === undefined || !startsOn || !endsOn) continue
    const fits = events
      .filter((e) => !e.skipped && startsOn <= e.endsOn && endsOn >= addDays(e.startsOn, -MATCH_DAYS))
      .sort((a, b) => gap(a, endsOn) - gap(b, endsOn) || a.startsOn.localeCompare(b.startsOn))
    const during = fits.filter((e) => startsOn <= e.endsOn && endsOn >= e.startsOn)
    for (const event of during.length > 0 ? during : fits.slice(0, 1)) {
      const current = matched.get(event.id)
      if (!current || rank < RANK[current.state]!) matched.set(event.id, offer)
    }
  }
  return matched
}

// Events close enough to need an offer now, and without one on or coming.
export function eventsWithoutOffer(events: PlannerEvent[], offers: BlanxerOffer[], today: string): PlannerEvent[] {
  const matched = matchOffers(events, offers)
  return comingUp(events, today).filter((event) => {
    const offer = matched.get(event.id)
    return !event.skipped && event.startsOn <= addDays(today, REMIND_DAYS) && (!offer || offer.state === 'ended')
  })
}
