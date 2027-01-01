import { formatPeriod, formatRupees } from '@/lib/format'
import { nepaliMonthsFrom } from '@/lib/nepaliCalendar'
import { CASE_DESIGNS, CASE_PERCENT } from '@/lib/offers/offers'
import type { ClearDesign } from '@/lib/planner/clearOffer'
import { STILL_SELLS } from '@/lib/planner/clearStock'
import { DATES_LEFT_DAYS, OFFER_LEAD_DAYS, REMIND_DAYS, comingUp, needsMoreDates, startOfferBy, type PlannerEvent } from '@/lib/planner/events'
import { MATCH_DAYS, matchOffers } from '@/lib/planner/matchOffers'
import { SLOW_AFTER_DAYS } from '@/lib/restock/slowStock'
import { Modal } from '../finance/Modal'
import { PageNotes } from '../PageNotes'
import { BlanxerOffers, type OfferRow } from './BlanxerOffers'
import { ComingUp } from './ComingUp'
import { EventForm } from './EventForm'
import { MonthCalendar } from './MonthCalendar'
import { SeasonLine } from './SeasonLine'

// The whole page, kept apart from its loading so it can be rendered with any rows.
export function PlannerReport({ events, offers, designs, offersMinutes, today }: {
  events: PlannerEvent[]
  // Null when Blanxer couldn't be read.
  offers: OfferRow[] | null
  // Null when stock couldn't be read.
  designs: ClearDesign[] | null
  offersMinutes: number
  today: string
}) {
  const matched = matchOffers(events, offers ?? [])
  const coming = comingUp(events, today)
  const planned = coming.filter((event) => !event.skipped)
  const offerByEvent = Object.fromEntries([...matched].map(([id, { name, state, discount }]) => [id, { name, state, discount }]))
  const hasOffer = (event: PlannerEvent) => ['running', 'scheduled'].includes(offerByEvent[event.id]?.state ?? '')
  const next = planned[0]
  const stuck = designs?.reduce((sum, design) => sum + design.cost, 0) ?? 0

  return (
    <div className="page space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-1.5">
            <h1 className="text-2xl font-bold text-ink">Events &amp; offers</h1>
            <PageNotes
              notes={[
                `Start an offer ${OFFER_LEAD_DAYS} days before the event. Today reminds you from ${REMIND_DAYS} days before, until Blanxer has one.`,
                `Offers are made in Blanxer and only read here, at most every ${offersMinutes} minutes. Nothing on this page changes the store.`,
                `An offer belongs to an event when it runs at some point from ${MATCH_DAYS} days before the event up to its last day. One that is on during several events counts for each of them. Otherwise it goes to the one nearest its end. Offers with no end date belong to none.`,
                `Stock to clear is in stock with no sale in ${SLOW_AFTER_DAYS} days. A design that sold ${STILL_SELLS} or more in that time is left out whole, even the phones and colours of it that don't move: those are on Slow stock. So are products listed in Blanxer in the last ${SLOW_AFTER_DAYS} days.`,
                'Last sold is about the phones and colours counted there, not the whole design.',
                'Money stuck is the units left times their cost in Blanxer. Left on each is the offer price less that cost, before packaging, ads and delivery. Where prices or costs differ within a design, it shows the worst one.',
                `${CASE_DESIGNS.join(' and ')} are already in the ${CASE_PERCENT}% code sent with Delivered emails. A customer could use it on top of a campaign.`,
                "During and before compare the same products over the same number of days. Other things change sales too, so it's a comparison, not proof.",
                'Festival days come from Hamro Patro and move each year. Date to confirm marks the ones it had not published yet.',
              ]}
            />
          </div>
          <p className="mt-1 max-w-prose text-sm text-muted">
            {next ? (hasOffer(next) ? `${next.name} is next, and its offer is in Blanxer.` : offers === null ? `${next.name} is next.` : startOfferBy(next) > today ? `${next.name} is next. Start its offer by ${formatPeriod(startOfferBy(next))}.` : `${next.name} is next. Start its offer now.`) : 'No events are coming up. Add one to plan an offer.'}
            {stuck > 0 && <> <strong className="font-semibold text-ink">{formatRupees(Math.round(stuck))}</strong> is stuck in stock that has stopped selling.</>}
          </p>
        </div>
        <Modal triggerLabel="Add an event" triggerClassName="btn-primary" title="Add an event"><EventForm /></Modal>
      </div>

      {needsMoreDates(coming, today) && (
        <p role="status" className="rounded-lg border border-gold-dark/40 bg-gold/15 px-4 py-3 text-sm text-ink">
          Fewer than {DATES_LEFT_DAYS} days of events are left. Add next year&apos;s dates from <a href="https://www.hamropatro.com/en" target="_blank" rel="noreferrer" className="text-link">Hamro Patro</a>.
        </p>
      )}

      {planned.length > 0 && <SeasonLine events={planned} withOffer={planned.filter(hasOffer).map((event) => event.id)} known={offers !== null} today={today} />}

      <div className="grid grid-cols-1 items-start gap-7 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <ComingUp events={planned} skipped={coming.filter((event) => event.skipped)} offers={offers && offerByEvent} designs={designs} offersMinutes={offersMinutes} today={today} />
        <MonthCalendar months={nepaliMonthsFrom(today)} events={planned} today={today} />
      </div>

      <BlanxerOffers offers={offers} today={today} />
    </div>
  )
}
