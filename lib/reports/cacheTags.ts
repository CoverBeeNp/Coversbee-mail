import { revalidateTag } from 'next/cache'

// What saved report data (lib/reports/cachedReports.ts) is built from. Anything
// that changes one of these must call expireReports, or pages keep showing the
// old figures for up to REPORT_MAX_AGE_SECONDS.
export type ReportSource = 'orders' | 'expenses' | 'stock' | 'ads'

export function reportTag(source: ReportSource): string {
  return `reports:${source}`
}

// Drops the saved copies at once, so the next page load reads new figures
// rather than showing old ones while it refreshes. Works in route handlers and
// server functions, not while a page renders.
export function expireReports(...sources: ReportSource[]): void {
  for (const source of sources) revalidateTag(reportTag(source), { expire: 0 })
}
