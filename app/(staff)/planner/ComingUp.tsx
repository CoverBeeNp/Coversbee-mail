'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import type { BlanxerOffer } from '@/lib/blanxer/offers'
import { formatPeriod } from '@/lib/format'
import { NEPALI_MONTHS, toNepali } from '@/lib/nepaliCalendar'
import type { ClearDesign } from '@/lib/planner/clearOffer'
import { setEventSkipped } from '@/lib/planner/eventActions'
import { daysAway, hamroPatroUrl, eventAnchor, startOfferBy, type PlannerEvent } from '@/lib/planner/events'
import { Modal } from '../finance/Modal'
import { ClearStock } from './ClearStock'
import { EventForm } from './EventForm'

// How many events show at first, and how many more each press adds.
const STEP = 5

export type EventOffer = Pick<BlanxerOffer, 'name' | 'state' | 'discount'>

function weekday(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })
}

function OfferState({ event, offers, today }: { event: PlannerEvent; offers: Record<string, EventOffer> | null; today: string }) {
  const offer = offers?.[event.id]
  const about = offer && [offer.name, offer.discount].filter(Boolean).join(', ')
  if (offer?.state === 'running') return <><b className="font-semibold text-positive">Running now</b><span className="text-muted">{about}</span></>
  if (offer?.state === 'scheduled') return <><b className="font-semibold text-positive">Scheduled in Blanxer</b><span className="text-muted">{about}</span></>
  const start = startOfferBy(event)
  return (
    <>
      <b className="font-semibold text-ink">{offers === null ? "Couldn't check Blanxer" : offer ? 'Offer ended' : 'No offer yet'}</b>
      <span className="text-muted">{offer ? about : event.startsOn < today ? 'Already started' : start > today ? `Start by ${formatPeriod(start)}` : 'Start it now'}</span>
    </>
  )
}

export function ComingUp({ events, skipped, offers, designs, offersMinutes, today }: {
  events: PlannerEvent[]
  skipped: PlannerEvent[]
  offers: Record<string, EventOffer> | null
  designs: ClearDesign[] | null
  offersMinutes: number
  today: string
}) {
  const router = useRouter()
  const [open, setOpen] = useState<string[]>([])
  const [count, setCount] = useState(STEP)
  const [pending, setPending] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function skip(event: PlannerEvent, value: boolean) {
    setPending(event.id)
    setError(null)
    try {
      setError(await setEventSkipped(event.id, value))
    } catch {
      setError("Couldn't save. Check your connection and try again.")
    } finally {
      setPending(null)
      router.refresh()
    }
  }

  return (
    <section>
      <h2 className="text-lg font-bold text-ink">Coming up</h2>
      {error && <p role="alert" className="alert-error mt-3">{error}</p>}
      {events.length === 0 && <p className="card mt-3 text-sm text-muted">Nothing planned. Press Add an event to start.</p>}
      <ul className="mt-3 border-t border-line empty:hidden">
        {events.slice(0, count).map((event) => {
          const isOpen = open.includes(event.id)
          const panel = `clear-${event.id}`
          const nepali = toNepali(event.startsOn)
          return (
            <li key={event.id} id={eventAnchor(event.id)} className="scroll-mt-6 border-b border-line">
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={isOpen ? panel : undefined}
                onClick={() => setOpen(isOpen ? open.filter((id) => id !== event.id) : [...open, event.id])}
                className="grid w-full cursor-pointer grid-cols-[3.25rem_minmax(0,1fr)_1.125rem] items-center gap-x-3 px-1 py-3.5 text-left transition-colors hover:bg-gold/10 md:grid-cols-[3.75rem_minmax(0,1fr)_auto_1.125rem] md:gap-x-4"
              >
                <span className="text-center leading-none">
                  <b className="block text-3xl font-extrabold tracking-tight text-ink">{nepali?.day ?? Number(event.startsOn.slice(8))}</b>
                  <span className="text-xs font-semibold text-gold-text">{nepali ? NEPALI_MONTHS[nepali.month - 1] : formatPeriod(event.startsOn.slice(0, 7))}</span>
                </span>
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <b className="font-bold text-ink">{event.name}</b>
                    {event.addedByStaff && <span className="badge-neutral">Added by you</span>}
                    {event.toConfirm && <span className="badge-gold">Date to confirm</span>}
                  </span>
                  <span className="block text-sm text-muted">{weekday(event.startsOn)}{event.endsOn > event.startsOn && ` to ${weekday(event.endsOn)}`}, {daysAway(event, today)}</span>
                </span>
                <span className="text-sm max-md:col-start-2 max-md:row-start-2 max-md:flex max-md:flex-wrap max-md:gap-x-2 md:text-right md:[&>*]:block">
                  <OfferState event={event} offers={offers} today={today} />
                </span>
                <svg aria-hidden viewBox="0 0 18 18" className={`size-[18px] transition-transform motion-reduce:transition-none max-md:col-start-3 max-md:row-start-1 ${isOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 7l5 5 5-5" />
                </svg>
              </button>
              {isOpen && (
                <div id={panel} className="mb-5 mt-1">
                  {event.toConfirm && (
                    <p className="mb-3 px-1 text-sm text-ink-soft">
                      Hamro Patro hadn&apos;t published this day when it was added. <a href={hamroPatroUrl(event.startsOn)} target="_blank" rel="noreferrer" className="text-link">Check it on Hamro Patro</a>, then press Edit event to correct or confirm it.
                    </p>
                  )}
                  {event.note && <p className="mb-3 px-1 text-sm text-ink-soft">{event.note}</p>}
                  <ClearStock designs={designs} offersMinutes={offersMinutes}>
                    <Modal triggerLabel="Edit event" triggerClassName="text-link cursor-pointer" title="Edit event"><EventForm key={`${event.name}${event.startsOn}${event.endsOn}${event.toConfirm}${event.note}`} existing={event} /></Modal>
                    <button type="button" className="text-link cursor-pointer disabled:opacity-50" disabled={pending !== null} onClick={() => skip(event, true)}>Skip this event</button>
                  </ClearStock>
                </div>
              )}
            </li>
          )
        })}
      </ul>
      {events.length > STEP && (
        <div className="mt-4 flex flex-wrap items-center gap-4">
          {count < events.length && <button type="button" className="btn-outline" onClick={() => setCount(count + STEP)}>Show {Math.min(STEP, events.length - count)} more</button>}
          {count > STEP && <button type="button" className="text-link cursor-pointer text-sm" onClick={() => setCount(STEP)}>Show fewer</button>}
          <span className="text-sm text-muted">{Math.min(count, events.length)} of {events.length} events</span>
        </div>
      )}
      {skipped.length > 0 && (
        <div className="mt-5 text-sm text-muted">
          <h3 className="font-semibold text-ink-soft">Skipped</h3>
          <ul className="mt-1 space-y-1">
            {skipped.map((event) => (
              <li key={event.id}>{event.name}, {weekday(event.startsOn)} <button type="button" className="text-link ml-2 cursor-pointer disabled:opacity-50" disabled={pending !== null} onClick={() => skip(event, false)} aria-label={`Bring back ${event.name}`}>Bring back</button></li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
