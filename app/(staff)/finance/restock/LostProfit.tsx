'use client'

import { useState } from 'react'
import { designName, phonesOf } from '@/lib/restock/phones'
import { profitLost, splitOption, type RestockRow } from '@/lib/restock/restock'
import { formatCount, formatRupees } from '@/lib/format'
import { ChartCard } from '../../charts/parts'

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
  const shown = showAll ? rows : top
  const total = lost(known)
  return (
    <ChartCard
      title="Reorder these first"
      takeaway={total > 0 && (known.length > top.length
        ? `These ${top.length} of ${formatCount(rows.length)} sold-out styles make up ${Math.round((lost(top) / total) * 100)}% of the profit lost while they are out of stock.`
        : 'Sold-out styles by the profit lost each week they are out of stock.')}
      empty={known.length === 0 && 'No sold-out style has both a price and a cost in Blanxer.'}
    >
      <div className="table-shell">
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
      {rows.length > top.length && (
        <button type="button" className="text-link mt-3 self-start text-sm" onClick={() => setShowAll((on) => !on)}>
          {showAll ? `Show the top ${top.length}` : `Show all ${formatCount(rows.length)} sold-out styles`}
        </button>
      )}
    </ChartCard>
  )
}
