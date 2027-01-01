'use client'

import { useState } from 'react'
import { formatPeriod } from '@/lib/format'
import { addDays, toNepali, type NepaliMonth } from '@/lib/nepaliCalendar'
import { startOfferBy, type PlannerEvent } from '@/lib/planner/events'

const WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const weekdayOf = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay()

// A wall calendar, one Nepali month at a time, opening on the next event's.
export function MonthCalendar({ months, events, today }: { months: NepaliMonth[]; events: PlannerEvent[]; today: string }) {
  const next = events.find((event) => event.startsOn >= today)
  const first = next ? months.findIndex((month) => next.startsOn >= month.firstDay && next.startsOn < addDays(month.firstDay, month.length)) : 0
  const [index, setIndex] = useState(Math.max(0, first))
  const month = months[index]
  if (!month) return <p className="card text-sm text-muted">The Nepali calendar in this app ends here. Its next years need adding.</p>

  const days = Array.from({ length: month.length }, (_, i) => addDays(month.firstDay, i))
  const last = days[days.length - 1]
  const inMonth = (day: string) => day >= month.firstDay && day <= last
  const list = [
    ...events.filter((event) => inMonth(event.startsOn)).map((event) => ({ day: event.startsOn, text: event.name, start: false })),
    ...events.filter((event) => inMonth(startOfferBy(event)) && startOfferBy(event) >= today).map((event) => ({ day: startOfferBy(event), text: `Start the ${event.name} offer`, start: true })),
  ].sort((a, b) => a.day.localeCompare(b.day) || Number(a.start) - Number(b.start))
  const round = 'grid size-9 cursor-pointer place-items-center rounded-full border border-line bg-surface text-lg leading-none hover:border-ink disabled:cursor-default disabled:opacity-30'

  return (
    <section aria-label="Nepali calendar" className="rounded-b-2xl rounded-t border border-t-[10px] border-line border-t-ink bg-surface p-4">
      <div className="flex items-center justify-between">
        <button type="button" aria-label="Month before" className={round} disabled={index === 0} onClick={() => setIndex(index - 1)}>‹</button>
        <div className="text-center" aria-live="polite">
          <h2 className="text-2xl font-extrabold leading-tight text-ink">{month.name} {month.year}</h2>
          <p className="text-sm text-muted">{formatPeriod(month.firstDay)} to {formatPeriod(last)}</p>
        </div>
        <button type="button" aria-label="Month after" className={round} disabled={index === months.length - 1} onClick={() => setIndex(index + 1)}>›</button>
      </div>
      <div className="mt-4 grid grid-cols-7 gap-y-1 text-center">
        {WEEK.map((name) => <span key={name} className={`pb-1 text-xs ${name === 'Sat' ? 'text-negative' : 'text-muted'}`}>{name}</span>)}
        {days.map((day, i) => {
          const onDay = events.filter((event) => day >= event.startsOn && day <= event.endsOn)
          const starts = events.some((event) => startOfferBy(event) === day)
          const saturday = weekdayOf(day) === 6
          const style = onDay.length > 0 ? 'bg-ink text-gold' : `${saturday ? 'text-negative' : 'text-ink'} ${starts ? 'ring-2 ring-inset ring-gold' : day === today ? 'bg-gold/25' : ''}`
          return (
            <span key={day} title={onDay.map((event) => event.name).join(', ') || undefined} aria-current={day === today ? 'date' : undefined} className={`flex h-12 flex-col items-center justify-center rounded-[10px] leading-none ${style}`} style={i === 0 ? { gridColumnStart: weekdayOf(day) + 1 } : undefined}>
              <b className="text-lg font-bold leading-none">{i + 1}</b>
              <small className={`mt-1 text-[11px] font-medium leading-none ${onDay.length > 0 ? 'text-paper/80' : 'text-muted'}`}>{Number(day.slice(8))}</small>
            </span>
          )
        })}
      </div>
      <ul className="mt-4 space-y-1.5 border-t border-line pt-3 text-sm">
        {list.length === 0 && <li className="text-muted">No events this month.</li>}
        {list.map((item) => (
          <li key={`${item.day}${item.text}`} className="flex justify-between gap-3">
            <b className={`whitespace-nowrap font-semibold ${item.start ? 'text-gold-text' : 'text-ink'}`}>{toNepali(item.day)?.day} {month.name}</b>
            <span className="text-right text-muted">{item.text}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
