import { nepalToday } from '@/lib/nepalTime'
import Link from 'next/link'
import { formatDate } from '@/lib/format'

function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10)
}

function buildPresets(): { label: string; from: string; to: string }[] {
  // Today in Nepal, so the first hours of a month count as that month.
  const today = nepalToday(new Date())
  const now = new Date(`${today}T00:00:00Z`)
  const startOfMonth = isoDate(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)))
  const last3MonthsStart = isoDate(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 2, 1)))
  const startOfYear = isoDate(new Date(Date.UTC(now.getUTCFullYear(), 0, 1)))

  return [
    { label: 'This month', from: startOfMonth, to: today },
    { label: 'Last 3 months', from: last3MonthsStart, to: today },
    { label: 'This year', from: startOfYear, to: today },
  ]
}

// basePath is the page the filter belongs to, so it works on more than one page.
export function DateRangeFilter({ from, to, basePath = '/finance' }: { from?: string; to?: string; basePath?: string }) {
  const presets = buildPresets()
  const isPreset = presets.some((preset) => preset.from === from && preset.to === to)
  const custom = Boolean(from || to) && !isPreset
  const customLabel = [from && `from ${formatDate(from)}`, to && `to ${formatDate(to)}`].filter(Boolean).join(' ')

  return (
    <div className="flex min-w-0 max-w-full flex-wrap items-start gap-3">
      <div className="segments" role="group" aria-label="Date range">
        <Link href={basePath} aria-current={!from && !to} className={`segment ${from || to ? '' : 'segment-on'}`}>All time</Link>
        {presets.map((preset) => {
          const active = from === preset.from && to === preset.to
          return (
            <Link key={preset.label} href={`${basePath}?from=${preset.from}&to=${preset.to}`} aria-current={active} className={`segment ${active ? 'segment-on' : ''}`}>
              {preset.label}
            </Link>
          )
        })}
      </div>
      {/* The key closes the panel once new dates are applied. */}
      <details key={`${from}-${to}`} className="relative">
        <summary className={`segment list-none border py-2.5 [&::-webkit-details-marker]:hidden ${custom ? 'segment-on border-ink' : 'border-line bg-surface'}`}>
          {custom ? `Showing ${customLabel}` : 'Pick dates'}
        </summary>
        <form action={basePath} method="get" className="absolute left-0 z-10 mt-2 grid w-64 gap-3 rounded-xl border border-line bg-surface p-4 shadow-lg">
          <div>
            <label className="field-label" htmlFor="from">From</label>
            <input id="from" name="from" type="date" defaultValue={from} className="field-input" />
          </div>
          <div>
            <label className="field-label" htmlFor="to">To</label>
            <input id="to" name="to" type="date" defaultValue={to} className="field-input" />
          </div>
          <button type="submit" className="btn-primary">Show these dates</button>
        </form>
      </details>
    </div>
  )
}
