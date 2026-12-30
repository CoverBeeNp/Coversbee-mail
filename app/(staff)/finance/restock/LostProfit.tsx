'use client'

import { useState } from 'react'
import { designName, phonesOf } from '@/lib/restock/phones'
import { profitLost, splitOption, type RestockRow } from '@/lib/restock/restock'
import { formatCount, formatRupees } from '@/lib/format'

const SHOWN_AT_FIRST = 10

function styleOf(row: RestockRow): string {
  const { colour, model } = splitOption(row.option_name)
  return [colour, phonesOf(model).join(', ')].filter(Boolean).join(', ')
}

// The sold-out styles costing the most, so a small budget goes to them first.
// rows: only sold-out ones, already in order.
export function LostProfit({ rows }: { rows: RestockRow[] }) {
  const [showAll, setShowAll] = useState(false)
  const known = rows.filter((row) => profitLost(row) !== null)
  const lost = (list: RestockRow[]) => list.reduce((sum, row) => sum + (profitLost(row) ?? 0), 0)
  const top = known.slice(0, SHOWN_AT_FIRST)
  // With no price or cost on any, there is nothing to rank by.
  const shown = showAll || top.length === 0 ? rows : top
  const total = lost(known)
  return (
    <details className="card group">
      <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden">
        <span className="flex items-start justify-between gap-4">
          <span className="min-w-0">
            <h2 className="font-semibold text-ink">Reorder these first</h2>
            <span className="mt-1 block max-w-prose text-sm text-muted">
              {known.length === 0
                ? 'No sold-out style has both a price and a cost in Blanxer.'
                : known.length > top.length && total > 0
                  ? `${top.length} of ${formatCount(rows.length)} sold-out styles make up ${Math.round((lost(top) / total) * 100)}% of the profit lost while they are out of stock.`
                  : 'Sold-out styles by the profit lost each week they are out of stock.'}
            </span>
          </span>
          <span className="text-link shrink-0 text-sm"><span className="group-open:hidden">Show</span><span className="hidden group-open:inline">Hide</span></span>
        </span>
      </summary>
      <div className="table-shell mt-4">
        <table>
          <thead>
            <tr>
              <th>Style</th>
              <th className="num max-xl:hidden">Sold in 90 days</th>
              <th className="num max-xl:hidden">Profit each</th>
              <th className="num">Lost a week</th>
              <th className="num">Order</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((row) => {
              const lostNow = profitLost(row)
              return (
                <tr key={row.variant_id}>
                  <td className="text-ink">{designName(row.product_name)}<span className="block text-sm text-muted">{styleOf(row)}</span></td>
                  <td className="num text-ink-soft max-xl:hidden">{formatCount(row.units_90)}</td>
                  <td className="num text-ink-soft max-xl:hidden">{lostNow === null ? '—' : formatRupees(row.price! - row.cost_per_item!)}</td>
                  <td className="num font-semibold text-ink">{lostNow === null ? '—' : formatRupees(Math.round(lostNow))}</td>
                  <td className="num text-ink-soft">{formatCount(row.order_qty)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {top.length > 0 && rows.length > top.length && (
        <button type="button" className="text-link mt-3 self-start text-sm" onClick={() => setShowAll((on) => !on)}>
          {showAll ? `Show the top ${top.length}` : `Show all ${formatCount(rows.length)} sold-out styles`}
        </button>
      )}
    </details>
  )
}
