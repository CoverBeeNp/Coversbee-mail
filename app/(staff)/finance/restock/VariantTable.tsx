'use client'

import { useMemo, useState } from 'react'
import { byUrgency, restockCsv, splitOption, STATUS_LABEL, type RestockRow } from '@/lib/restock/restock'
import { formatAmount, formatCount, formatDate } from '@/lib/format'
import { ExportCsvButton } from '../ExportCsvButton'

const TREND: Record<string, string> = { up: 'Rising', flat: 'Steady', down: 'Slowing' }
const SHOWN_AT_FIRST = 60

function weeks(value: number | null): string {
  return value === null ? '—' : value >= 52 ? '52+' : value.toFixed(1)
}

// Every variant, most urgent first, with filters for design and phone model.
// The CSV holds the variants to order among those shown.
export function VariantTable({ rows }: { rows: RestockRow[] }) {
  const [design, setDesign] = useState('')
  const [search, setSearch] = useState('')
  const [onlyToOrder, setOnlyToOrder] = useState(true)
  const [showAll, setShowAll] = useState(false)

  const designs = useMemo(() => [...new Set(rows.map((r) => r.product_name ?? ''))].filter(Boolean).sort(), [rows])
  const shown = useMemo(() => {
    const words = search.toLowerCase().split(/\s+/).filter(Boolean)
    return rows
      .filter((r) => !design || r.product_name === design)
      .filter((r) => !onlyToOrder || r.order_qty > 0)
      .filter((r) => {
        const text = `${r.product_name ?? ''} ${r.option_name ?? ''}`.toLowerCase()
        return words.every((w) => text.includes(w))
      })
      .sort(byUrgency)
  }, [rows, design, search, onlyToOrder])
  const visible = showAll ? shown : shown.slice(0, SHOWN_AT_FIRST)
  const today = new Date().toISOString().slice(0, 10)

  return (
    <section className="table-shell">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line px-5 py-3">
        <h2 className="font-semibold text-ink">By variant</h2>
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-xs text-muted">
            Design
            <select className="field-input mt-1 h-9 w-44 py-0 text-sm" value={design} onChange={(e) => setDesign(e.target.value)}>
              <option value="">All designs</option>
              {designs.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </label>
          <label className="text-xs text-muted">
            Colour or phone
            <input className="field-input mt-1 h-9 w-48 text-sm" placeholder="e.g. iPhone 16" value={search} onChange={(e) => setSearch(e.target.value)} />
          </label>
          <label className="mb-2 flex items-center gap-2 text-sm text-ink-soft">
            <input type="checkbox" checked={onlyToOrder} onChange={(e) => setOnlyToOrder(e.target.checked)} />
            Only what to order
          </label>
          <ExportCsvButton filename={`restock-${today}.csv`} csv={restockCsv(shown)} />
        </div>
      </div>

      {shown.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted">{onlyToOrder ? 'Nothing to order for this filter.' : 'No variants match.'}</p>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table>
              <thead>
                <tr>
                  <th>Design</th>
                  <th>Colour</th>
                  <th>Phone</th>
                  <th>Status</th>
                  <th className="text-right">In stock</th>
                  <th className="text-right">Sold 7 / 30 / 90 days</th>
                  <th className="text-right">Per week</th>
                  <th>Trend</th>
                  <th className="text-right">Weeks left</th>
                  <th className="text-right">Order</th>
                  <th className="text-right">Cost</th>
                  <th>Last sale</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((r) => {
                  const { colour, model } = splitOption(r.option_name)
                  return (
                    <tr key={r.variant_id}>
                      <td className="whitespace-nowrap text-ink">{r.product_name}</td>
                      <td className="whitespace-nowrap text-ink-soft">{colour ?? '—'}</td>
                      <td className="whitespace-nowrap text-ink-soft">{model ?? '—'}</td>
                      <td className={`whitespace-nowrap ${r.status === 'out' ? 'font-semibold text-negative' : 'text-ink-soft'}`}>{STATUS_LABEL[r.status]}</td>
                      <td className="text-right tabular-nums text-ink-soft">{formatCount(r.stock)}</td>
                      <td className="whitespace-nowrap text-right tabular-nums text-ink-soft">
                        {formatCount(r.units_7)} / {formatCount(r.units_30)} / {formatCount(r.units_90)}
                      </td>
                      <td className="text-right tabular-nums text-ink-soft">{r.weekly_rate.toFixed(2)}</td>
                      <td className="text-ink-soft">{r.trend ? TREND[r.trend] : '—'}</td>
                      <td className="text-right tabular-nums text-ink-soft">{weeks(r.weeks_left)}</td>
                      <td className={`text-right tabular-nums ${r.order_qty > 0 ? 'font-semibold text-ink' : 'text-ink-soft'}`}>{r.order_qty || '—'}</td>
                      <td className="whitespace-nowrap text-right tabular-nums text-ink-soft">{r.order_cost === null ? '—' : `Rs ${formatAmount(r.order_cost)}`}</td>
                      <td className="whitespace-nowrap text-ink-soft">{r.last_sale_day ? formatDate(r.last_sale_day) : '—'}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          {shown.length > SHOWN_AT_FIRST && (
            <div className="border-t border-line px-5 py-3">
              <button type="button" className="text-xs font-semibold text-gold-dark hover:underline" onClick={() => setShowAll((v) => !v)}>
                {showAll ? `Show the first ${SHOWN_AT_FIRST}` : `Show all ${shown.length} variants`}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  )
}
