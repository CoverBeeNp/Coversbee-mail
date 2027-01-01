'use client'

import { useState } from 'react'
import { formatCount, formatMonth, formatRupees } from '@/lib/format'
import { DEFAULT_DISCOUNT, DISCOUNTS, offerOn, type ClearDesign } from '@/lib/planner/clearOffer'

const lastSold = (day: string | null) => (day ? formatMonth(day.slice(0, 7)) : 'No sale on record')
const PHONES_SHOWN = 4
const DESIGNS_SHOWN = 8

function Rupees({ range }: { range: [number, number] | null }) {
  if (!range) return '—'
  return <><span className="whitespace-nowrap">{formatRupees(range[0])}</span>{range[1] > range[0] && <> <span className="whitespace-nowrap">to {formatCount(range[1])}</span></>}</>
}

function phoneList(phones: string[]): string {
  const more = phones.length - PHONES_SHOWN
  return phones.slice(0, PHONES_SHOWN).join(', ') + (more > 0 ? ` and ${more} more` : '')
}

// Slow stock to put on offer, and what each discount would leave. The links for
// the event itself go in the footer.
export function ClearStock({ designs, offersMinutes, children }: { designs: ClearDesign[] | null; offersMinutes: number; children: React.ReactNode }) {
  const [percent, setPercent] = useState(DEFAULT_DISCOUNT)
  const [all, setAll] = useState(false)
  const shown = all ? designs : designs?.slice(0, DESIGNS_SHOWN)
  return (
    <div className="table-shell">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
        <div>
          <h3 className="font-semibold text-ink">Clear at this event</h3>
          <p className="text-sm text-muted">Stock that has stopped selling, most money stuck first.</p>
        </div>
        {designs && designs.length > 0 && (
          <div className="segments" role="group" aria-label="Try a discount">
            {DISCOUNTS.map((value) => (
              <button key={value} type="button" aria-pressed={value === percent} onClick={() => setPercent(value)} className={`segment ${value === percent ? 'segment-on' : ''}`}>{value}% off</button>
            ))}
          </div>
        )}
      </div>
      {!shown ? (
        <p className="border-t border-line px-4 py-4 text-sm text-muted">Couldn&apos;t load the stock. Reload the page to try again.</p>
      ) : shown.length === 0 ? (
        <p className="border-t border-line px-4 py-4 text-sm text-muted">No unsold stock to clear right now.</p>
      ) : (
        <table className="border-t border-line">
          <thead>
            <tr>
              <th>Case</th>
              <th className="max-lg:hidden">Last sold</th>
              <th className="num">Stock</th>
              <th className="num max-md:hidden">Money stuck</th>
              <th className="num max-lg:hidden">Now</th>
              <th className="num">Offer</th>
              <th className="num">Left on each</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((design) => {
              const { now, offer, left, lowest } = offerOn(design, percent)
              return (
                <tr key={design.design}>
                  <td>
                    <b className="font-semibold text-ink">{design.design}</b>
                    {design.phones.length > 0 && <span className="block text-xs text-muted">{phoneList(design.phones)}</span>}
                    <span className="block text-xs text-negative lg:hidden">{design.lastSale ? `Last sold ${lastSold(design.lastSale)}` : lastSold(null)}</span>
                    {design.codePercent !== null && <span className="block text-xs font-semibold text-negative">Already in your {design.codePercent}% code</span>}
                  </td>
                  <td className="whitespace-nowrap text-negative max-lg:hidden">{lastSold(design.lastSale)}</td>
                  <td className="num text-ink">{formatCount(design.units)}</td>
                  <td className="num whitespace-nowrap text-ink max-md:hidden">
                    {design.cost > 0 ? formatRupees(Math.round(design.cost)) : '—'}
                    {design.unitsWithoutCost > 0 && <span className="block text-xs text-muted">{formatCount(design.unitsWithoutCost)} with no cost</span>}
                  </td>
                  <td className="num text-ink-soft max-lg:hidden"><Rupees range={now} /></td>
                  <td className="num font-bold text-ink"><Rupees range={offer} /></td>
                  <td className="num">
                    {left === null ? <span className="text-muted">No cost entered</span> : <span className={`font-semibold ${left < 0 ? 'text-negative' : 'text-positive'}`}>{left < 0 ? `${formatRupees(Math.round(-left))} loss` : formatRupees(Math.round(left))}</span>}
                    {lowest !== null && <span className="block text-xs text-muted">lowest {formatRupees(lowest)}</span>}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
      {designs && shown && shown.length < designs.length && (
        <div className="border-t border-line px-4 py-3"><button type="button" className="text-link cursor-pointer text-sm" onClick={() => setAll(true)}>Show {designs.length - shown.length} more</button></div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-line bg-paper px-4 py-3 text-sm text-muted">
        <span>Make the campaign in Blanxer. It shows here within {offersMinutes} minutes.</span>
        <span className="flex gap-4">{children}</span>
      </div>
    </div>
  )
}
