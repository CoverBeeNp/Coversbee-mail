'use client'

import { useState } from 'react'
import { CHART } from '@/lib/chartTheme'

export type TableView = { columns: string[]; rows: (string | number)[][] }

// Every chart sits in one of these: a title that says what it shows, an
// optional takeaway, and the same numbers as a table.
export function ChartCard({
  title,
  takeaway,
  controls,
  table,
  empty,
  className = '',
  children,
}: {
  title: string
  takeaway?: React.ReactNode
  controls?: React.ReactNode
  // Leave out when every value is already printed beside its mark.
  table?: TableView
  // Shown instead of the chart when there is nothing to plot.
  empty?: string | false
  className?: string
  children: React.ReactNode
}) {
  const [asTable, setAsTable] = useState(false)
  return (
    <section className={`card flex min-w-0 flex-col ${className}`}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1 basis-56">
          <h3 className="font-semibold text-ink">{title}</h3>
          {!empty && takeaway && <p className="mt-1 max-w-prose text-sm text-muted">{takeaway}</p>}
        </div>
        {!empty && (
          <div className="flex flex-wrap items-center gap-3">
            {controls}
            {table && (
              <button type="button" className="text-link text-sm print:hidden" onClick={() => setAsTable((on) => !on)}>
                {asTable ? 'Show chart' : 'Show table'}
              </button>
            )}
          </div>
        )}
      </div>
      {empty ? <p className="py-8 text-center text-sm text-muted">{empty}</p> : asTable && table ? <DataTable table={table} /> : children}
    </section>
  )
}

function DataTable({ table }: { table: TableView }) {
  return (
    <div className="table-shell max-h-96 overflow-y-auto">
      <table>
        <thead>
          <tr>{table.columns.map((column, i) => <th key={column} className={i > 0 ? 'num' : undefined}>{column}</th>)}</tr>
        </thead>
        <tbody>
          {table.rows.map((row, r) => (
            <tr key={r}>{row.map((value, i) => <td key={i} className={i > 0 ? 'num whitespace-nowrap text-ink-soft' : 'text-ink'}>{value}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export type Series = { label: string; color: string; line?: boolean }

function Swatch({ color, line }: { color: string; line?: boolean }) {
  return <span aria-hidden className={`inline-block shrink-0 ${line ? 'h-0.5 w-4' : 'size-2.5 rounded-sm'}`} style={{ backgroundColor: color }} />
}

export function ChartLegend({ series }: { series: Series[] }) {
  return (
    <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-soft">
      {series.map((s) => (
        <li key={s.label} className="flex items-center gap-2"><Swatch {...s} />{s.label}</li>
      ))}
    </ul>
  )
}

// The box shown while pointing at a chart. `rows` turns the hovered datum into
// lines; a line with a colour gets its swatch.
export function ChartTip<T>({
  active,
  payload,
  title,
  rows,
}: {
  active?: boolean
  payload?: { payload: T }[]
  title: (datum: T) => string
  rows: (datum: T) => { label: string; value: string; color?: string }[]
}) {
  if (!active || !payload?.length) return null
  const datum = payload[0].payload
  return (
    <div className="rounded-lg border border-line bg-surface px-3 py-2 text-sm shadow-sm">
      <p className="font-semibold text-ink">{title(datum)}</p>
      <dl>
        {rows(datum).map((row) => (
          <div key={row.label} className="flex items-center justify-between gap-4">
            <dt className="flex items-center gap-2 text-ink-soft">{row.color && <Swatch color={row.color} />}{row.label}</dt>
            <dd className="font-medium tabular-nums text-ink">{row.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

export function Choice<T extends string>({ options, value, onChange, label }: { options: { key: T; label: string }[]; value: T; onChange: (key: T) => void; label: string }) {
  return (
    <div className="segments" role="group" aria-label={label}>
      {options.map((option) => (
        <button key={option.key} type="button" aria-pressed={value === option.key} onClick={() => onChange(option.key)} className={`segment ${value === option.key ? 'segment-on' : ''}`}>
          {option.label}
        </button>
      ))}
    </div>
  )
}

export type BarRow = { label: string; value: number; display: string; detail?: string; color?: string; parts?: { value: number; color: string }[] }

// Ranked bars with the name before and the value after each one, so nothing is
// hidden behind a hover. Rows are buttons when they filter something.
export function BarList({
  rows,
  color,
  selected,
  onSelect,
}: {
  rows: BarRow[]
  color: string
  selected?: string | null
  onSelect?: (label: string) => void
}) {
  const max = Math.max(...rows.map((row) => row.value), 0)
  return (
    <ul className="space-y-1">
      {rows.map((row) => {
        const faded = Boolean(selected) && selected !== row.label
        const inside = (
          <>
            <span className="min-w-0 text-left text-ink-soft">
              <span className="block [overflow-wrap:anywhere]">{row.label}</span>
              {row.detail && <span className="block text-xs text-muted">{row.detail}</span>}
            </span>
            <span className="flex h-3 gap-0.5 overflow-hidden rounded-r" style={{ width: max > 0 ? `${Math.max((row.value / max) * 100, row.value > 0 ? 1 : 0)}%` : 0, opacity: faded ? 0.35 : 1 }}>
              {(row.parts ?? [{ value: 1, color: row.color ?? color }]).filter((part) => part.value > 0).map((part) => <span key={part.color} className="min-w-px" style={{ flex: `${part.value} 1 0`, backgroundColor: part.color }} />)}
            </span>
            <span className="text-right font-semibold tabular-nums text-ink">{row.display}</span>
          </>
        )
        const layout = 'grid w-full grid-cols-[minmax(0,9rem)_minmax(0,1fr)_auto] items-center gap-3 py-1.5 text-sm'
        return (
          <li key={row.label}>
            {onSelect ? (
              <button type="button" aria-pressed={selected === row.label} onClick={() => onSelect(row.label)} className={`${layout} cursor-pointer rounded-lg transition-colors hover:bg-paper`}>{inside}</button>
            ) : (
              <div className={layout}>{inside}</div>
            )}
          </li>
        )
      })}
    </ul>
  )
}

export type SplitPart = { key: string; label: string; value: number; display: string; detail?: string; color: string; fixed?: boolean }

// One whole and what it is made of. Every part is named with its value below
// the bar. Parts are buttons when they filter something, except `fixed` ones.
export function SplitBar({ parts, selected, onSelect }: { parts: SplitPart[]; selected?: string | null; onSelect?: (key: string) => void }) {
  const faded = (key: string) => Boolean(selected) && selected !== key
  return (
    <div className="@container">
      <div aria-hidden className="flex h-7 gap-0.5 overflow-hidden rounded-md">
        {parts.filter((part) => part.value > 0).map((part) => (
          <span key={part.key} title={`${part.label}: ${part.display}`} className="min-w-0.5 transition-opacity" style={{ flex: `${part.value} 1 0`, backgroundColor: part.color, opacity: faded(part.key) ? 0.35 : 1 }} />
        ))}
      </div>
      <ul className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 @3xl:grid-cols-[repeat(auto-fit,minmax(9rem,1fr))]">
        {parts.map((part) => {
          const inside = (
            <>
              <span className="flex items-center gap-2 text-sm text-ink-soft"><Swatch color={part.color} />{part.label}</span>
              <span className="mt-0.5 block font-semibold tabular-nums text-ink">{part.display}</span>
              {part.detail && <span className="block text-xs text-muted">{part.detail}</span>}
            </>
          )
          return (
            <li key={part.key}>
              {onSelect && !part.fixed
                ? <button type="button" aria-pressed={selected === part.key} onClick={() => onSelect(part.key)} className={`w-full cursor-pointer rounded-lg border p-2.5 text-left transition-colors hover:border-ink ${selected === part.key ? 'border-ink bg-paper' : 'border-line'}`}>{inside}</button>
                : <div className={onSelect ? 'border border-transparent p-2.5' : 'py-1.5'}>{inside}</div>}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

export const CHART_CURSOR = { fill: CHART.grid, fillOpacity: 0.45 }
