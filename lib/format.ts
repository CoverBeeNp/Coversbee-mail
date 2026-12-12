export function formatAmount(value: number): string {
  return value.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
}

export function formatPercent(value: number): string {
  return `${value.toFixed(2)}%`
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
