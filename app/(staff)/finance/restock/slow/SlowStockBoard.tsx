'use client'

import { useMemo, useState } from 'react'
import { slowCsv, slowGroupNames, slowGroups, slowTotal, type SlowAge, type SlowGroupBy, type SlowStyle } from '@/lib/restock/slowStock'
import { CHART } from '@/lib/chartTheme'
import { formatAmount, formatCount, formatDate, formatRupees } from '@/lib/format'
import { BarList, Choice } from '../../../charts/parts'
import { ExportCsvButton } from '../../ExportCsvButton'

const GROUPS_SHOWN = 12
const STYLES_SHOWN = 25

type AgeFilter = 'all' | SlowAge
const BY: { key: SlowGroupBy; label: string }[] = [
  { key: 'design', label: 'By design' },
  { key: 'phone', label: 'By phone' },
]

// Where the money sits, and the styles behind it. Picking a bar narrows the list.
export function SlowStockBoard({ styles, ages }: { styles: SlowStyle[]; ages: { key: SlowAge; label: string }[] }) {
  const [by, setBy] = useState<SlowGroupBy>('design')
  const [age, setAge] = useState<AgeFilter>('all')
  const [picked, setPicked] = useState<string | null>(null)
  const [allGroups, setAllGroups] = useState(false)
  const [allStyles, setAllStyles] = useState(false)

  const aged = useMemo(() => (age === 'all' ? styles : styles.filter((s) => s.age === age)), [styles, age])
  const groups = useMemo(() => slowGroups(aged, by), [aged, by])
  // A pick with nothing left under the new filter is dropped.
  const current = groups.some((g) => g.name === picked) ? picked : null
  const listed = current ? aged.filter((s) => slowGroupNames(s, by).includes(current)) : aged
  const total = slowTotal(listed)
  const shown = allStyles ? listed : listed.slice(0, STYLES_SHOWN)

  return (
    <>
      <div className="flex flex-wrap gap-3">
        <Choice label="Group stock" options={BY} value={by} onChange={(next) => { setBy(next); setPicked(null); setAllGroups(false) }} />
        <Choice<AgeFilter> label="Last sale" options={[{ key: 'all', label: 'All' }, ...ages]} value={age} onChange={setAge} />
      </div>
      {listed.length === 0 ? (
        <p className="card text-sm text-muted">Nothing in stock fits this filter.</p>
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[22rem_minmax(0,1fr)]">
          <section className="card">
            <h2 className="font-semibold text-ink">Where the money is</h2>
            <p className="mb-3 mt-1 text-sm text-muted">Cost of the unsold stock, in rupees. Pick one to list only its styles.</p>
            <BarList
              color={CHART.expenses}
              selected={current}
              onSelect={(name) => { setPicked(name === current ? null : name); setAllStyles(false) }}
              rows={(allGroups ? groups : groups.slice(0, GROUPS_SHOWN)).map((g) => ({
                label: g.name,
                value: g.cost,
                display: formatAmount(Math.round(g.cost)),
                detail: `${formatCount(g.units)} ${g.units === 1 ? 'unit' : 'units'}`,
              }))}
            />
            {groups.length > GROUPS_SHOWN && (
              <button type="button" className="text-link mt-3 text-sm" onClick={() => setAllGroups((on) => !on)}>
                {allGroups ? 'Show fewer' : `Show all ${groups.length}`}
              </button>
            )}
          </section>

          <section className="table-shell">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
              <div>
                <h2 className="font-semibold text-ink">{current ?? 'Every slow style'}</h2>
                <p className="text-sm text-muted">
                  {formatCount(total.units)} {total.units === 1 ? 'unit' : 'units'}, {formatRupees(Math.round(total.cost))}
                  {total.unitsWithoutCost > 0 && ` plus ${formatCount(total.unitsWithoutCost)} with no cost in Blanxer`}
                </p>
              </div>
              <div className="flex items-center gap-4">
                {current && <button type="button" className="text-link text-sm" onClick={() => setPicked(null)}>Show all</button>}
                <ExportCsvButton filename="slow-stock.csv" csv={slowCsv(listed)} />
              </div>
            </div>
            <table>
              <thead>
                <tr>
                  <th>Style</th>
                  <th className="num">Left</th>
                  <th className="num max-md:hidden">Last sale</th>
                  <th className="num max-md:hidden">Sells for (Rs)</th>
                  <th className="num">Cost (Rs)</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((s) => (
                  <tr key={s.id}>
                    <td className="text-ink">
                      {s.design}
                      <span className="block text-sm text-muted">{[s.colour, s.model].filter(Boolean).join(', ') || 'One style'}</span>
                      <span className="block text-xs text-muted md:hidden">{s.lastSale ? `Last sold ${formatDate(s.lastSale)}` : 'No sale on record'}</span>
                    </td>
                    <td className="num text-ink">{formatCount(s.units)}</td>
                    <td className="num whitespace-nowrap text-ink-soft max-md:hidden">{s.lastSale ? formatDate(s.lastSale) : 'None on record'}</td>
                    <td className="num text-ink-soft max-md:hidden">{s.price ? formatAmount(s.price) : '—'}</td>
                    <td className="num font-semibold text-ink">{s.cost === null ? '—' : formatAmount(Math.round(s.cost))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {listed.length > STYLES_SHOWN && (
              <div className="border-t border-line px-4 py-3">
                <button type="button" className="text-link text-sm" onClick={() => setAllStyles((on) => !on)}>
                  {allStyles ? 'Show fewer' : `Show all ${formatCount(listed.length)} styles`}
                </button>
              </div>
            )}
          </section>
        </div>
      )}
    </>
  )
}
