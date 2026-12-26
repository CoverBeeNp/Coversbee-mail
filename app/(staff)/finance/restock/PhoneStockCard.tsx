'use client'

import { useMemo, useState } from 'react'
import { restockCsv } from '@/lib/restock/restock'
import { newestFirst, type PhoneStock, type PhoneStyle, type StyleState } from '@/lib/restock/phones'
import { CHART } from '@/lib/chartTheme'
import { formatAmount, formatCount, formatDate, formatRupees } from '@/lib/format'
import { BarList, Choice } from '../../charts/parts'
import { ExportCsvButton } from '../ExportCsvButton'

type Order = 'gaps' | 'sales' | 'newest'
const ORDERS: { key: Order; label: string }[] = [
  { key: 'gaps', label: 'Sold out' },
  { key: 'sales', label: 'Best selling' },
  { key: 'newest', label: 'Newest' },
]

const CHIP: Record<StyleState, string> = {
  sold_out: 'border-negative/40 bg-negative/10',
  low: 'border-gold-dark bg-gold/25',
  in_stock: 'border-line bg-surface',
  quiet: 'border-dashed border-line bg-paper',
  never: 'border-dashed border-line bg-paper',
}

const PHONES_SHOWN = 12

const LEGEND: { state: StyleState; label: string }[] = [
  { state: 'sold_out', label: 'Sold out, still selling' },
  { state: 'low', label: 'Running low' },
  { state: 'in_stock', label: 'In stock' },
  { state: 'quiet', label: 'None left, no sale in 90 days' },
]

// "Black" on its own. A product with one style on this phone has no colour.
function colourOf(style: PhoneStyle): string {
  return style.colour ?? 'One style'
}

function leftText(style: PhoneStyle): string {
  if (style.state === 'sold_out') return 'Sold out'
  return style.row.stock > 0 ? `${formatCount(style.row.stock)} left` : 'None left'
}

// Pick a phone, then see what has run out on it.
export function PhoneStockCard({ phones, phone, onPick }: { phones: PhoneStock[]; phone: string; onPick: (phone: string) => void }) {
  const [order, setOrder] = useState<Order>('gaps')
  const [showAll, setShowAll] = useState(false)
  const sorted = useMemo(() => {
    if (order === 'sales') return [...phones].sort((a, b) => b.units90 - a.units90)
    return order === 'newest' ? [...phones].sort(newestFirst) : phones
  }, [phones, order])
  const current = phones.find((p) => p.phone === phone) ?? phones[0]
  if (!current) return null
  const bySales = order === 'sales'

  return (
    <section className="card">
      <h2 className="font-semibold text-ink">Pick a phone</h2>
      <p className="mt-1 max-w-prose text-sm text-muted">Then see which designs and colours have run out on it, and how many of each to order.</p>
      <div className="mt-4 grid grid-cols-1 gap-6 lg:grid-cols-[21rem_minmax(0,1fr)]">
        <div className="min-w-0">
          <Choice label="List phones by" options={ORDERS} value={order} onChange={setOrder} />
          <select aria-label="Phone" className="field-input mt-3 lg:hidden" value={current.phone} onChange={(e) => onPick(e.target.value)}>
            {sorted.map((p) => (
              <option key={p.phone} value={p.phone}>{p.phone} ({bySales ? `${formatCount(p.units90)} sold` : `${formatCount(p.soldOut)} sold out`})</option>
            ))}
          </select>
          <div className="mt-3 max-lg:hidden">
            <BarList
              color={bySales ? CHART.count : CHART.loss}
              selected={current.phone}
              onSelect={onPick}
              rows={(showAll ? sorted : sorted.slice(0, PHONES_SHOWN)).map((p) => ({
                label: p.phone,
                value: bySales ? p.units90 : p.soldOut,
                display: formatCount(bySales ? p.units90 : p.soldOut),
                detail: bySales ? `${formatCount(p.soldOut)} styles sold out` : `${formatCount(p.units90)} sold in 90 days`,
              }))}
            />
            {sorted.length > PHONES_SHOWN && (
              <button type="button" className="text-link mt-3 text-sm" onClick={() => setShowAll((on) => !on)}>
                {showAll ? 'Show fewer' : `Show all ${sorted.length} phones`}
              </button>
            )}
          </div>
        </div>
        <PhoneDetail key={current.phone} phone={current} />
      </div>
    </section>
  )
}

function PhoneDetail({ phone }: { phone: PhoneStock }) {
  const [showNever, setShowNever] = useState(false)
  const toOrder = phone.styles.filter((s) => s.row.order_qty > 0)
  const never = phone.styles.filter((s) => s.state === 'never').length
  const shown = phone.styles.filter((s) => showNever || s.state !== 'never')
  const designs = [...shown.reduce((map, s) => map.set(s.design, [...(map.get(s.design) ?? []), s]), new Map<string, PhoneStyle[]>())]

  return (
    <div className="min-w-0" aria-live="polite">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-xl font-bold text-ink">{phone.phone}</h3>
          <p className="mt-1 text-sm text-ink-soft">
            {phone.soldOut > 0 ? `${formatCount(phone.soldOut)} ${phone.soldOut === 1 ? 'style is' : 'styles are'} sold out but still selling.` : 'Nothing that sells has run out.'}{' '}
            {formatCount(phone.stock)} in stock, {formatCount(phone.units90)} sold in 90 days.
          </p>
        </div>
        {toOrder.length > 0 && <ExportCsvButton filename={`restock-${phone.phone.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`} csv={restockCsv(phone.styles.map((s) => s.row))} />}
      </div>

      {toOrder.length > 0 && (
        <>
          <h4 className="mb-2 mt-5 text-sm font-semibold text-ink">
            To order: {formatCount(phone.orderQty)} {phone.orderQty === 1 ? 'unit' : 'units'}, about {formatRupees(Math.round(phone.orderCost))}
            {phone.orderWithoutCost > 0 && ` plus ${formatCount(phone.orderWithoutCost)} with no cost in Blanxer`}
          </h4>
          <div className="table-shell">
            <table>
              <thead>
                <tr>
                  <th>Style</th>
                  <th className="num">Left</th>
                  <th className="num">Sold<span className="max-md:hidden"> in 90 days</span></th>
                  <th className="num max-md:hidden">Last sale</th>
                  <th className="num">Order</th>
                  <th className="num max-md:hidden">Cost (Rs)</th>
                </tr>
              </thead>
              <tbody>
                {toOrder.map((s) => (
                  <tr key={s.row.variant_id}>
                    <td className="text-ink">{s.design}{s.colour && <span className="block text-sm text-muted">{s.colour}</span>}</td>
                    <td className={`num ${s.state === 'sold_out' ? 'font-semibold text-negative' : 'text-ink-soft'}`}>{formatCount(Math.max(0, s.row.stock))}</td>
                    <td className="num text-ink-soft">{formatCount(s.row.units_90)}</td>
                    <td className="num whitespace-nowrap text-ink-soft max-md:hidden">{s.row.last_sale_day ? formatDate(s.row.last_sale_day) : '—'}</td>
                    <td className="num font-semibold text-ink">{formatCount(s.row.order_qty)}</td>
                    <td className="num text-ink-soft max-md:hidden">{s.row.order_cost === null ? '—' : formatAmount(s.row.order_cost)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <h4 className="mt-6 text-sm font-semibold text-ink">Every style</h4>
      <p className="mb-2 text-sm text-muted">What is left of each colour, and its sales in the last 90 days.</p>
      <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted" aria-label="What the colours mean">
        {LEGEND.map(({ state, label }) => (
          <li key={state} className="flex items-center gap-1.5"><span aria-hidden className={`size-3 rounded-sm border ${CHIP[state]}`} />{label}</li>
        ))}
      </ul>
      {designs.length === 0 && <p className="text-sm text-muted">Nothing for this phone has been stocked or sold yet.</p>}
      <dl className="divide-y divide-line">
        {designs.map(([design, styles]) => (
          <div key={design} className="grid gap-x-4 gap-y-2 py-3 sm:grid-cols-[9rem_minmax(0,1fr)]">
            <dt className="text-sm font-medium text-ink">{design}</dt>
            <dd>
              <ul className="flex flex-wrap gap-2">
                {styles.map((s) => (
                  <li key={s.row.variant_id} className={`rounded-lg border px-3 py-1.5 text-xs ${CHIP[s.state]}`}>
                    <span className="block text-sm font-medium text-ink">{colourOf(s)}</span>
                    <span className={s.state === 'sold_out' ? 'font-semibold text-negative' : 'text-ink-soft'}>{leftText(s)}</span>
                    {s.row.units_90 > 0 && <span className="text-ink-soft">, {formatCount(s.row.units_90)} {s.row.units_90 === 1 ? 'sale' : 'sales'}</span>}
                  </li>
                ))}
              </ul>
            </dd>
          </div>
        ))}
      </dl>
      {never > 0 && (
        <button type="button" className="text-link mt-3 text-sm" onClick={() => setShowNever((on) => !on)}>
          {showNever ? 'Hide styles never sold' : `Show ${formatCount(never)} more listed in Blanxer but never sold, with none in stock`}
        </button>
      )}
    </div>
  )
}
