export function previousMonthKey(month: string): string {
  const [year, m] = month.split('-').map(Number)
  const date = new Date(Date.UTC(year, m - 2, 1))
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`
}

export function nextMonthKey(month: string): string {
  const [year, m] = month.split('-').map(Number)
  return new Date(Date.UTC(year, m, 1)).toISOString().slice(0, 7)
}

export function lastDayOf(month: string): string {
  const [year, m] = month.split('-').map(Number)
  return new Date(Date.UTC(year, m, 0)).toISOString().slice(0, 10)
}
