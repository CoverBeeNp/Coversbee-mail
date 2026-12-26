'use client'

import { useState } from 'react'
import type { ColorPerformance } from '@/lib/analytics/colorPerformance'
import type { DeviceModelPerformance } from '@/lib/analytics/deviceModels'
import type { ProductProfit } from '@/lib/analytics/productProfit'
import { CHART } from '@/lib/chartTheme'
import { formatAmount, formatPercent } from '@/lib/format'
import { BarList, ChartCard, Choice } from '../charts/parts'

type SortKey = 'revenue' | 'profit' | 'units'
const SORTS: { key: SortKey; label: string }[] = [
  { key: 'revenue', label: 'Revenue' },
  { key: 'profit', label: 'Product profit' },
  { key: 'units', label: 'Units' },
]
const BAR_COLOR: Record<SortKey, string> = { revenue: CHART.revenue, profit: CHART.profit, units: CHART.count }
const PRODUCTS_SHOWN = 10
const COLORS_SHOWN = 8
// Below this, a product's margin covers too little of its sales to stand alone.
const COST_KNOWN_ENOUGH = 95

type Breakdown = { products: ProductProfit[]; colors: ColorPerformance[] }

export function ProductSection({ all, byModel, deviceModels }: { all: Breakdown; byModel: Record<string, Breakdown>; deviceModels: DeviceModelPerformance[] }) {
  const [sort, setSort] = useState<SortKey>('revenue')
  const [colorSort, setColorSort] = useState<'revenue' | 'unitsSold'>('revenue')
  const [model, setModel] = useState<string | null>(null)
  const [showAll, setShowAll] = useState(false)

  const { products, colors } = model ? (byModel[model] ?? { products: [], colors: [] }) : all
  const sorted = [...products].sort((a, b) => (b[sort] ?? -Infinity) - (a[sort] ?? -Infinity))
  const visible = showAll ? sorted : sorted.slice(0, PRODUCTS_SHOWN)
  const max = Math.max(...sorted.map((p) => p[sort] ?? 0), 1)
  const total = products.reduce((sum, p) => sum + p.revenue, 0)
  const top = [...products].sort((a, b) => b.revenue - a.revenue)[0]
  const partCost = visible.some((p) => p.profit !== null && p.costKnownPercent < COST_KNOWN_ENOUGH)

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <ChartCard
        className="lg:col-span-2"
        title={model ? `What sells for ${model}` : 'What sells, and what it earns'}
        takeaway={top && total > 0 && `${top.name} brings in ${formatPercent((top.revenue / total) * 100)} of product sales. Product profit is the sale less what the product cost, before other expenses.`}
        controls={
          <>
            {model && <button type="button" className="text-link text-sm" onClick={() => setModel(null)}>Show every phone</button>}
            <Choice label="Rank products by" options={SORTS} value={sort} onChange={setSort} />
          </>
        }
        empty={products.length === 0 && (model ? `No products recorded for ${model}.` : 'No product sales in these dates.')}
      >
        <div className="table-shell">
          <table>
            <thead>
              <tr>
                <th>Product</th>
                <th className="w-1/3 max-md:hidden"><span className="sr-only">Compared</span></th>
                <th className="num">Revenue</th>
                <th className="num">Profit</th>
                <th className="num">Margin</th>
                <th className="num max-md:hidden">Units</th>
                <th className="num max-md:hidden">Lost</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((p) => {
                const bar = <span className="block h-3 rounded-r" style={{ width: `${Math.max(((p[sort] ?? 0) / max) * 100, 0)}%`, backgroundColor: BAR_COLOR[sort] }} />
                return (
                  <tr key={p.name}>
                    <td className="font-medium text-ink">
                      {p.name}
                      <span className="mt-1 block md:hidden">{bar}</span>
                      <span className="mt-1 block text-xs font-normal text-muted md:hidden">{formatAmount(p.units)} units</span>
                    </td>
                    <td className="max-md:hidden">{bar}</td>
                    <td className="num text-ink-soft">{formatAmount(Math.round(p.revenue))}</td>
                    <td className="num text-ink-soft">{p.profit === null ? '—' : `${formatAmount(Math.round(p.profit))}${p.costKnownPercent < COST_KNOWN_ENOUGH ? '*' : ''}`}</td>
                    <td className="num text-ink-soft">{p.marginPercent === null ? '—' : formatPercent(p.marginPercent)}</td>
                    <td className="num text-ink-soft max-md:hidden">{formatAmount(p.units)}</td>
                    <td className="num text-ink-soft max-md:hidden">{formatPercent(p.lostPercent)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {sorted.length > PRODUCTS_SHOWN && (
            <button type="button" className="text-link px-4 py-3 text-sm" onClick={() => setShowAll((on) => !on)}>
              {showAll ? `Show the top ${PRODUCTS_SHOWN}` : `Show all ${sorted.length} products`}
            </button>
          )}
        </div>
        <p className="mt-3 text-xs text-muted">
          {partCost && '* Some sales have no product cost in Blanxer, so this counts only the ones that do. '}
          A dash means no cost is entered. Lost is the share of units in cancelled or returned orders.
        </p>
      </ChartCard>

      <ChartCard title="Phone models by units sold" takeaway="Press a phone to see only its products and colours." empty={deviceModels.length === 0 && 'No phone models recognised in these orders.'}>
        <BarList color={CHART.count} selected={model} onSelect={(label) => setModel((current) => (current === label ? null : label))} rows={deviceModels.map((d) => ({ label: d.model, value: d.unitsSold, display: formatAmount(d.unitsSold) }))} />
      </ChartCard>

      <ChartCard
        title={model ? `Colours for ${model}` : 'Colours'}
        controls={<Choice label="Rank colours by" options={[{ key: 'revenue', label: 'Revenue' }, { key: 'unitsSold', label: 'Units' }]} value={colorSort} onChange={setColorSort} />}
        empty={colors.length === 0 && 'No colours recognised in these orders.'}
      >
        <BarList
          color={colorSort === 'revenue' ? CHART.revenue : CHART.count}
          rows={[...colors].sort((a, b) => b[colorSort] - a[colorSort]).slice(0, COLORS_SHOWN).map((c) => ({ label: c.color, value: c[colorSort], display: formatAmount(Math.round(c[colorSort])) }))}
        />
      </ChartCard>
    </div>
  )
}
