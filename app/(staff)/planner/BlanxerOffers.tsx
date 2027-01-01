import type { BlanxerOffer, OfferState } from '@/lib/blanxer/offers'
import { formatCount, formatPeriod, formatRupees } from '@/lib/format'
import { daysBetween } from '@/lib/nepaliCalendar'
import type { Sold } from '@/lib/planner/offerResult'

export type OfferRow = BlanxerOffer & { result: { during: Sold; before: Sold } | null }

const STATE: Record<OfferState, { text: string; className: string }> = {
  running: { text: 'Running', className: 'font-semibold text-positive' },
  scheduled: { text: 'Scheduled', className: 'font-semibold text-positive' },
  draft: { text: 'Draft', className: 'text-muted' },
  paused: { text: 'Paused', className: 'text-muted' },
  ended: { text: 'Ended', className: 'text-ink-soft' },
  cancelled: { text: 'Cancelled', className: 'text-muted' },
}

function dates({ startsOn, endsOn }: OfferRow): string {
  if (startsOn && endsOn) return startsOn === endsOn ? formatPeriod(startsOn) : `${formatPeriod(startsOn)} to ${formatPeriod(endsOn)}`
  if (endsOn) return `Until ${formatPeriod(endsOn)}`
  return startsOn ? `From ${formatPeriod(startsOn)}, no end date` : 'No end date'
}

const profit = (sold: Sold) => (sold.profit === null ? 'Cost missing' : formatRupees(Math.round(sold.profit)))

function Result({ offer, today }: { offer: OfferRow; today: string }) {
  if (offer.kind === 'code') return <span className="text-muted">{offer.uses ? `Used ${offer.uses === 1 ? 'once' : `${formatCount(offer.uses)} times`}` : 'Not used yet'}</span>
  if (offer.state === 'scheduled' && offer.startsOn) {
    const days = daysBetween(today, offer.startsOn)
    return <span className="text-muted">{days <= 0 ? 'Starts today' : days === 1 ? 'Starts tomorrow' : `Starts in ${days} days`}</span>
  }
  if (!offer.result) return <span className="text-muted">{offer.state === 'ended' ? "Blanxer didn't say which cases" : 'Shown when it ends'}</span>
  const { during, before } = offer.result
  const most = Math.max(during.units, before.units, 1)
  return (
    <div className="grid max-w-72 grid-cols-[3rem_minmax(0,1fr)_2rem] items-center gap-x-2 gap-y-1 text-xs">
      {[{ label: 'During', sold: during, bar: 'bg-ink' }, { label: 'Before', sold: before, bar: 'bg-line' }].map(({ label, sold, bar }) => (
        <div key={label} className="contents">
          <span className="text-muted">{label}</span>
          <i className={`h-2.5 rounded-sm ${bar}`} style={{ width: `${(sold.units / most) * 100}%` }} />
          <b className="font-semibold tabular-nums text-ink">{formatCount(sold.units)}</b>
        </div>
      ))}
    </div>
  )
}

export function BlanxerOffers({ offers, today }: { offers: OfferRow[] | null; today: string }) {
  return (
    <section>
      <h2 className="text-lg font-bold text-ink">Offers from Blanxer</h2>
      <p className="mt-1 max-w-prose text-sm text-muted">What each campaign sold, against the same number of days before it. A comparison, not proof.</p>
      {offers === null ? (
        <p className="card mt-3 text-sm text-muted">Couldn&apos;t read the offers from Blanxer. Reload the page to try again.</p>
      ) : offers.length === 0 ? (
        <p className="card mt-3 text-sm text-muted">No campaigns or codes in Blanxer yet.</p>
      ) : (
        <div className="table-shell mt-3">
          <table>
            <thead>
              <tr><th>Offer</th><th className="max-md:hidden">Dates</th><th>State</th><th>Cases sold</th><th className="num max-md:hidden">Profit</th></tr>
            </thead>
            <tbody>
              {offers.map((offer) => (
                <tr key={offer.id}>
                  <td>
                    <b className="font-semibold text-ink">{offer.name}</b>
                    <span className="block text-xs text-muted">{[offer.discount, offer.kind === 'code' && (offer.discount ? 'discount code' : 'Discount code')].filter(Boolean).join(', ')}</span>
                    <span className="block text-xs text-muted md:hidden">{dates(offer)}</span>
                  </td>
                  <td className="text-ink-soft max-md:hidden">{dates(offer)}</td>
                  <td className={STATE[offer.state].className}>{STATE[offer.state].text}</td>
                  <td>
                    <Result offer={offer} today={today} />
                    {offer.result && <span className="mt-1 block text-xs text-muted md:hidden">Profit {profit(offer.result.during)}, {profit(offer.result.before)} before</span>}
                  </td>
                  <td className="num max-md:hidden">{offer.result ? <><b className="font-semibold text-ink">{profit(offer.result.during)}</b><span className="block text-xs text-muted">{profit(offer.result.before)} before</span></> : <span className="text-muted">—</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
