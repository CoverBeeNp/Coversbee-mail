'use client'

import { useState } from 'react'
import type { DesignRestock } from '@/lib/restock/restock'
import { formatAmount, formatCount } from '@/lib/format'

function weeks(value: number | null): string {
  return value === null ? '—' : value >= 52 ? '52+' : value.toFixed(1)
}

// One row per design: how much stock it has, how fast it sells, and how much
// of it to order across its variants.
// Designs with no sales in 30 days and nothing to order wait behind a button.
export function DesignTable({ designs }: { designs: DesignRestock[] }) {
  const [showQuiet, setShowQuiet] = useState(false)
  const active = designs.filter((d) => d.orderQty > 0 || d.units30 > 0)
  const quiet = designs.length - active.length
  const shown = showQuiet ? designs : active
  return (
    <section className="table-shell">
      <h2 className="border-b border-line px-5 py-3 font-semibold text-ink">By design</h2>
      <div className="overflow-x-auto">
        <table>
          <thead>
            <tr>
              <th>Design</th>
              <th className="text-right">In stock</th>
              <th className="text-right">Sold in 30 days</th>
              <th className="text-right">Per week</th>
              <th className="text-right">Weeks left</th>
              <th className="text-right">Variants out</th>
              <th className="text-right">To order</th>
              <th className="text-right">Order cost</th>
              <th className="text-right">Boost conversations, 30 days</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((d) => (
              <tr key={d.productId}>
                <td className="text-ink">{d.name}</td>
                <td className="text-right tabular-nums text-ink-soft">{formatCount(d.stock)}</td>
                <td className="text-right tabular-nums text-ink-soft">{formatCount(d.units30)}</td>
                <td className="text-right tabular-nums text-ink-soft">{d.weeklyRate.toFixed(1)}</td>
                <td className="text-right tabular-nums text-ink-soft">{weeks(d.weeksLeft)}</td>
                <td className="text-right tabular-nums text-ink-soft">{d.outVariants ? formatCount(d.outVariants) : '—'}</td>
                <td className={`text-right tabular-nums ${d.orderQty > 0 ? 'font-semibold text-ink' : 'text-ink-soft'}`}>{d.orderQty ? formatCount(d.orderQty) : '—'}</td>
                <td className="text-right tabular-nums text-ink-soft">
                  {d.orderQty ? `Rs ${formatAmount(d.orderCost)}${d.orderWithoutCost ? '*' : ''}` : '—'}
                </td>
                <td className="text-right tabular-nums text-ink-soft">{d.adConversations ? formatCount(d.adConversations) : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {quiet > 0 && (
        <div className="border-t border-line px-5 py-3">
          <button type="button" className="text-xs font-semibold text-gold-dark hover:underline" onClick={() => setShowQuiet((v) => !v)}>
            {showQuiet ? 'Hide designs with no recent sales' : `Show ${quiet} more ${quiet === 1 ? 'design' : 'designs'} with no sales in 30 days and nothing to order`}
          </button>
        </div>
      )}
      <p className="border-t border-line px-5 py-3 text-xs text-muted">
        * Some variants to order have no cost in Blanxer, so the cost leaves them out. A design being boosted now may sell faster than its past pace.
      </p>
    </section>
  )
}
