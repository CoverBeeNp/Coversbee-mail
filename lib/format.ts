// Whole rupees show no decimals. Part rupees keep one.
export function formatAmount(value: number): string {
  return value.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 1 })
}

export function formatRupees(value: number): string {
  return `${value < 0 ? '-' : ''}Rs ${formatAmount(Math.abs(value))}`
}

// Chart axes, where long numbers collide: 60,000 becomes 60k.
export function formatShort(value: number): string {
  return Math.abs(value) >= 1000 ? `${(value / 1000).toLocaleString('en-US', { maximumFractionDigits: 1 })}k` : value.toLocaleString('en-US')
}

// '2026-07' becomes 'Jul 26'.
export function formatMonth(month: string): string {
  const [year, monthNumber] = month.split('-').map(Number)
  const name = new Date(Date.UTC(year, monthNumber - 1, 1)).toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' })
  return `${name} ${String(year).slice(2)}`
}

// '2026-07' becomes 'July 2026'.
export function formatMonthLong(month: string): string {
  const [year, monthNumber] = month.split('-').map(Number)
  return new Date(Date.UTC(year, monthNumber - 1, 1)).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
}

// A chart's month or day: 'Jul 26' for a month, 'Jul 3' for a day.
export function formatPeriod(period: string): string {
  if (period.length === 7) return formatMonth(period)
  return new Date(`${period}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
}

// The server's clock is UTC, so times staff read are put in Nepal time.
export function formatNepalTime(iso: string): string {
  return new Date(iso).toLocaleString('en-US', { timeZone: 'Asia/Kathmandu', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
}

export function formatPercent(value: number): string {
  return `${value.toFixed(1)}%`
}

// Dates stored without a time, or shown by calendar day, use UTC so they don't
// shift a day with the viewer's timezone. CSV exports keep ISO dates.
export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' })
}

export function formatDays(days: number | null): string {
  return days === null ? '—' : `${days.toFixed(1)} days`
}

// Meta reports ad spend in US dollars, and it stays in dollars.
export function formatUsd(value: number): string {
  return `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

export function formatCount(value: number): string {
  return Math.round(value).toLocaleString('en-US')
}
