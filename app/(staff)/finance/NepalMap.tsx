'use client'

import { useMemo, useState } from 'react'
import type { DistrictRow, DistrictSales } from '@/lib/analytics/orderPatterns'
import { DISTRICTS, MAP_HEIGHT, MAP_WIDTH } from '@/lib/geo/nepalDistricts'
import { shadeOf, shadeSteps } from '@/lib/geo/shadeSteps'
import { CHART, SHADES } from '@/lib/chartTheme'
import { formatAmount, formatCount, formatPercent, formatRupees, formatShort } from '@/lib/format'
import { BarList, ChartCard, Choice } from '../charts/parts'

type Measure = 'orders' | 'revenue' | 'lost'
const MEASURES: { key: Measure; label: string }[] = [
  { key: 'orders', label: 'Orders' },
  { key: 'revenue', label: 'Revenue' },
  { key: 'lost', label: 'Lost' },
]
const COLOURS: Record<Measure, { shades: readonly string[]; bar: string }> = {
  orders: { shades: SHADES.count, bar: CHART.count },
  revenue: { shades: SHADES.revenue, bar: CHART.revenue },
  lost: { shades: SHADES.loss, bar: CHART.loss },
}
const LISTED = 8
const PLACES_LISTED = 5
// Below this many orders, one cancelled order swings the share too far.
const ENOUGH_FOR_LOST = 5
const LOST_STEPS = [0, 10, 20, 30, 40]

// The valley's three districts are tiny on the country map and take most of
// the orders, so they are drawn again, larger, in the empty corner.
const VALLEY = new Set(['Kathmandu', 'Lalitpur', 'Bhaktapur'])
const INSET = { x: 776, y: 34, scale: 4.4, left: 628, top: 368, width: 46, height: 61 }

function tried(row: DistrictRow): number {
  return row.orders + row.lost
}

function valueOf(row: DistrictRow | undefined, measure: Measure): number {
  if (!row) return 0
  if (measure === 'lost') return tried(row) < ENOUGH_FOR_LOST ? 0 : row.lostPercent
  return row[measure]
}

function show(value: number, measure: Measure): string {
  return measure === 'lost' ? formatPercent(value) : measure === 'revenue' ? formatAmount(Math.round(value)) : formatCount(value)
}

export function NepalMap({ sales }: { sales: DistrictSales }) {
  const [measure, setMeasure] = useState<Measure>('orders')
  const [picked, setPicked] = useState<string | null>(null)
  const [hovered, setHovered] = useState<string | null>(null)

  const byName = useMemo(() => new Map(sales.districts.map((row) => [row.district, row])), [sales])
  const ranked = sales.districts.filter((row) => valueOf(row, measure) > 0).sort((a, b) => valueOf(b, measure) - valueOf(a, measure))
  const steps = measure === 'lost' ? LOST_STEPS : shadeSteps(valueOf(ranked[0], measure))
  const { shades, bar } = COLOURS[measure]
  // With fewer steps than shades, the darkest shade still marks the top step.
  const shade = (step: number) => shades[shades.length - steps.length + step]
  const fill = (name: string) => {
    const step = shadeOf(valueOf(byName.get(name), measure), steps)
    return step === null ? CHART.grid : shade(step)
  }

  const top = sales.districts[0]
  const current = hovered ?? picked ?? top?.district ?? null
  const reached = sales.districts.filter((row) => row.orders > 0).length
  const unplacedOrders = sales.unplaced.reduce((sum, place) => sum + place.orders, 0)

  // One handler for every shape: each carries its district's name.
  const nameAt = (event: React.SyntheticEvent) => (event.target as SVGElement).dataset?.district ?? null
  const shape = ({ name, path }: { name: string; path: string }) => (
    <path key={name} data-district={name} d={path} fill={fill(name)} stroke={CHART.surface} strokeWidth={1} vectorEffect="non-scaling-stroke" className="cursor-pointer" />
  )
  const outline = DISTRICTS.find((d) => d.name === current)
  const ring = outline && <path d={outline.path} fill="none" stroke={measure === 'revenue' ? CHART.count : CHART.revenue} strokeWidth={3} strokeLinejoin="round" vectorEffect="non-scaling-stroke" pointerEvents="none" />

  return (
    <ChartCard
      className="lg:col-span-2"
      title="Where orders go"
      takeaway={top && sales.orders > 0 && `${top.district} takes ${formatPercent((top.orders / sales.orders) * 100)} of orders. ${reached} of Nepal's ${DISTRICTS.length} districts have ordered. Point at or press a district to see it.`}
      controls={<Choice label="Shade districts by" options={MEASURES} value={measure} onChange={setMeasure} />}
      empty={sales.districts.length === 0 && 'No delivery places recorded in these dates.'}
      table={{
        columns: ['District', 'Orders', 'Revenue (Rs)', 'Cancelled or returned'],
        rows: sales.districts.map((row) => [row.district, formatCount(row.orders), formatAmount(Math.round(row.revenue)), formatPercent(row.lostPercent)]),
      }}
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="min-w-0">
          <div className="relative">
            {/* The list beside it holds the same districts for keyboard and screen reader. */}
            <svg
              aria-hidden
              viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
              className="block h-auto w-full"
              onPointerOver={(event) => setHovered(nameAt(event))}
              onPointerLeave={() => setHovered(null)}
              onClick={(event) => setPicked(nameAt(event) ?? picked)}
            >
              {DISTRICTS.map(shape)}
              {ring}
              <g transform={`translate(${INSET.x} ${INSET.y}) scale(${INSET.scale}) translate(${-INSET.left} ${-INSET.top})`}>
                <rect x={INSET.left} y={INSET.top} width={INSET.width} height={INSET.height} rx={2} fill={CHART.surface} stroke={CHART.grid} vectorEffect="non-scaling-stroke" />
                {DISTRICTS.filter((d) => VALLEY.has(d.name)).map(shape)}
                {current && VALLEY.has(current) && ring}
              </g>
            </svg>
            <p className="pointer-events-none absolute right-0 top-0 whitespace-nowrap text-xs text-muted max-sm:-top-2" style={{ width: `${((MAP_WIDTH - INSET.x) / MAP_WIDTH) * 100}%` }}><span className="max-sm:hidden">Kathmandu </span>Valley</p>
          </div>
          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted" aria-label="Shades">
            <li className="flex items-center gap-1.5"><span aria-hidden className="size-3 rounded-sm" style={{ backgroundColor: CHART.grid }} />{measure === 'lost' ? `None, or under ${ENOUGH_FOR_LOST} orders` : 'None'}</li>
            {steps.map((start, i) => (
              <li key={start} className="flex items-center gap-1.5">
                <span aria-hidden className="size-3 rounded-sm" style={{ backgroundColor: shade(i) }} />
                {stepLabel(start, steps[i + 1], measure)}
              </li>
            ))}
          </ul>
          {sales.unplaced.length > 0 && (
            <p className="mt-2 text-xs text-muted">
              Not on the map: {formatCount(unplacedOrders)} {unplacedOrders === 1 ? 'order' : 'orders'} to {sales.unplaced.map((p) => p.place).join(', ')}.
            </p>
          )}
        </div>

        <div className="min-w-0 space-y-4">
          {current && <DistrictDetail name={current} row={byName.get(current)} allOrders={sales.orders} />}
          <div>
            <h4 className="text-sm font-semibold text-ink">{measure === 'lost' ? 'Most often lost' : 'Top districts'}</h4>
            <BarList
              color={bar}
              selected={picked}
              onSelect={(name) => setPicked(name === picked ? null : name)}
              rows={ranked.slice(0, LISTED).map((row) => ({ label: row.district, value: valueOf(row, measure), display: show(valueOf(row, measure), measure) }))}
            />
          </div>
        </div>
      </div>
    </ChartCard>
  )
}

function stepLabel(start: number, next: number | undefined, measure: Measure): string {
  // Orders are whole numbers, so their steps can say exactly what they hold.
  if (measure === 'orders' && next !== undefined) {
    const from = Math.max(1, start)
    return from === next - 1 ? formatCount(from) : `${formatCount(from)} to ${formatCount(next - 1)}`
  }
  const unit = measure === 'lost' ? '%' : ''
  if (next === undefined) return start === 0 ? 'Some' : `${formatShort(start)}${unit} or more`
  return start === 0 ? `Under ${formatShort(next)}${unit}` : `${formatShort(start)} to ${formatShort(next)}${unit}`
}

function DistrictDetail({ name, row, allOrders }: { name: string; row: DistrictRow | undefined; allOrders: number }) {
  const province = DISTRICTS.find((d) => d.name === name)?.province
  const places = row?.places.filter((p) => p.orders > 0) ?? []
  const more = places.length - PLACES_LISTED
  return (
    // A fixed least height, so the list below stays put while pointing around.
    <div className="min-h-56 rounded-lg bg-paper px-4 py-3 text-sm lg:min-h-64">
      <p className="text-lg font-bold text-ink">{name}</p>
      <p className="text-muted">{province} Province</p>
      {!row ? (
        <p className="mt-3 text-ink-soft">No orders in these dates.</p>
      ) : (
        <dl className="mt-3 space-y-1">
          <Fact label="Orders" value={`${formatCount(row.orders)} (${formatPercent(allOrders > 0 ? (row.orders / allOrders) * 100 : 0)})`} />
          <Fact label="Revenue" value={formatRupees(Math.round(row.revenue))} />
          <Fact label="Cancelled or returned" value={`${formatCount(row.lost)} (${formatPercent(row.lostPercent)})`} />
        </dl>
      )}
      {places.length > 1 && (
        <p className="mt-3 text-xs text-muted">
          {places.slice(0, PLACES_LISTED).map((p) => `${p.place} ${formatCount(p.orders)}`).join(', ')}
          {more > 0 && ` and ${more} more`}
        </p>
      )}
    </div>
  )
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-muted">{label}</dt>
      <dd className="font-semibold tabular-nums text-ink">{value}</dd>
    </div>
  )
}
