import { formatPeriod } from '@/lib/format'
import { addDays, daysBetween, formatNepali, nepaliMonthsFrom, toNepali } from '@/lib/nepaliCalendar'
import { SEASON_DAYS, startOfferBy, type PlannerEvent } from '@/lib/planner/events'

// Room for the white tile after a bar, in percent of the strip.
const TILE = 5
const LANE_TOP = 56
const LANE_HEIGHT = 48

const at = (today: string, day: string) => (Math.max(0, daysBetween(today, day)) / SEASON_DAYS) * 100

// From today on, each event as the days its offer should run. The list below
// says the same in words, so screen readers skip this.
export function SeasonLine({ events, withOffer, known, today }: { events: PlannerEvent[]; withOffer: string[]; known: boolean; today: string }) {
  const end = addDays(today, SEASON_DAYS)
  const months = nepaliMonthsFrom(today).filter((month) => month.firstDay > today && month.firstDay < end)
  const lanes: number[] = []
  const bars = events
    .filter((event) => event.startsOn >= today && event.startsOn <= end)
    .map((event) => {
      const left = at(today, startOfferBy(event))
      const right = at(today, event.startsOn)
      const free = lanes.findIndex((until) => until <= left)
      const lane = free === -1 ? lanes.length : free
      lanes[lane] = right + TILE
      return { event, left, width: right - left, lane, on: withOffer.includes(event.id) }
    })
  if (bars.length === 0) return null
  const nepaliToday = toNepali(today)

  return (
    <div aria-hidden className="overflow-x-auto rounded-2xl bg-ink px-5 py-5 text-paper max-md:-mx-4 max-md:rounded-none md:px-6">
      <div className="min-w-[860px]">
        <div className="mb-4 flex gap-6 text-sm text-paper/75">
          <span className="flex items-center gap-2"><i className="h-3 w-7 rounded border border-dashed border-gold" />{known ? 'Run an offer here, none in Blanxer yet' : 'Run an offer here'}</span>
          {known && <span className="flex items-center gap-2"><i className="h-3 w-7 rounded bg-gold" />Offer set up in Blanxer</span>}
          <span className="flex items-center gap-2"><i className="h-3 w-3.5 rounded bg-paper" />The day itself</span>
        </div>
        <div className="relative mr-10" style={{ height: LANE_TOP + lanes.length * LANE_HEIGHT + 20 }}>
          {months.map((month) => (
            <div key={month.firstDay} className="absolute inset-y-0 border-l border-paper/20 pl-2 font-semibold" style={{ left: `${at(today, month.firstDay)}%` }}>
              {/* A month that starts at the very end has no room for its name. */}
              {at(today, month.firstDay) < 92 && <>{month.name}<span className="block whitespace-nowrap text-xs font-normal text-paper/60">from {formatPeriod(month.firstDay)}</span></>}
            </div>
          ))}
          <div className="absolute inset-y-0 left-0 border-l-2 border-gold">
            <span className="absolute bottom-0 left-2 whitespace-nowrap text-xs font-semibold text-gold">Today{nepaliToday && `, ${formatNepali(nepaliToday)}`}</span>
          </div>
          {bars.map(({ event, left, width, lane, on }) => (
            <div
              key={event.id}
              title={event.name}
              className={`absolute flex h-[34px] items-center rounded-l-md text-sm font-semibold ${on ? 'bg-gold text-ink' : 'border border-r-0 border-dashed border-gold text-paper'}`}
              style={{ left: `${left}%`, width: `${width}%`, top: LANE_TOP + lane * LANE_HEIGHT }}
            >
              <span className="min-w-0 flex-1 truncate pl-2 pr-1">{event.name}</span>
              <span className="absolute left-full z-10 -mt-px grid h-[42px] min-w-[34px] place-items-center rounded-md bg-paper text-lg font-extrabold text-ink ring-[3px] ring-ink">
                {toNepali(event.startsOn)?.day ?? Number(event.startsOn.slice(8))}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
