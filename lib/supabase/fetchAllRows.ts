import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/database.types'

// Any table or view in lib/database.types.ts, so a misspelt name fails the build.
export type TableOrView = keyof Database['public']['Tables'] | keyof Database['public']['Views']

// PostgREST caps a single response at 1000 rows, so every row has to be read
// in explicitly ordered pages. Without an `order by` the server is free to
// return a different arbitrary 1000 rows on each request.
//
// A failed page throws rather than returning what was read so far: partial
// data would silently understate revenue, freeze wrong numbers into a monthly
// statement.
const PAGE_SIZE = 1000
// Pages read at the same time after the first. Kept low, because each page of a
// report view makes the database work the whole view out again.
const PARALLEL_PAGES = 4

export async function fetchAllRows<T>(
  supabase: SupabaseClient,
  table: TableOrView,
  columns: string,
  orderColumn: string,
  // A unique column to break ties in orderColumn. Pass null when orderColumn
  // is already unique, as in views that have no `id`.
  tiebreakColumn: string | null = 'id',
  // Only rows whose orderColumn is at or after this time.
  since?: string
): Promise<T[]> {
  async function readPage(offset: number): Promise<T[]> {
    let query = supabase.from(table).select(columns).order(orderColumn, { ascending: true })
    if (tiebreakColumn) query = query.order(tiebreakColumn, { ascending: true })
    if (since) query = query.gte(orderColumn, since)
    const { data, error } = await query.range(offset, offset + PAGE_SIZE - 1)
    if (error) throw new Error(`Failed to load ${table}: ${error.message}`)
    return (data ?? []) as unknown as T[]
  }

  const rows = await readPage(0)
  if (rows.length < PAGE_SIZE) return rows

  // More than one page: read the rest a few at a time, until one isn't full.
  for (let offset = PAGE_SIZE; ; offset += PAGE_SIZE * PARALLEL_PAGES) {
    const pages = await Promise.all(Array.from({ length: PARALLEL_PAGES }, (_, i) => readPage(offset + i * PAGE_SIZE)))
    for (const page of pages) {
      rows.push(...page)
      if (page.length < PAGE_SIZE) return rows
    }
  }
}
