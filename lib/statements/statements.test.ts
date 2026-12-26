import { beforeEach, describe, expect, it, vi } from 'vitest'

type Row = Record<string, unknown>
const tables: Record<string, Row[]> = {}

// Just enough of the Supabase client for these functions.
function from(table: string) {
  let rows = tables[table] ??= []
  let change: Row | null = null
  const finish = () => {
    if (change) for (const row of rows) Object.assign(row, change)
    return { data: rows, error: null }
  }
  const query = {
    select: () => query,
    order: () => query,
    range: () => query,
    limit: () => query,
    eq: (key: string, value: unknown) => { rows = rows.filter((row) => row[key] === value); return query },
    update: (values: Row) => { change = values; return query },
    insert: async (values: Row) => { tables[table].push(values); return { error: null } },
    maybeSingle: async () => ({ data: finish().data[0] ?? null, error: null }),
    then: (resolve: (value: unknown) => void) => resolve({ ...finish(), count: rows.length }),
  }
  return query
}

vi.mock('@/lib/auth/requireUser', () => ({ requireUser: async () => ({}) }))
vi.mock('@/lib/supabase/server', () => ({ createServiceClient: () => ({ from }) }))
vi.mock('@/lib/supabase/fetchAllRows', () => ({ fetchAllRows: async (_client: unknown, table: string) => tables[table] }))

import { saveMonthEndBalance } from './statements'

const month = (key: string) => tables.monthly_statements.find((row) => row.month === key)

beforeEach(() => {
  tables.monthly_statements = []
  tables.expenses = [{ amount: 400, expense_date: '2026-06-10', category: { name: 'Packaging' } }]
  tables.orders = [
    // 19:00 UTC on 31 May is 1 June in Nepal.
    { status: 'Delivered', total: 1100, delivery_charge: 100, created_at: '2026-05-31T19:00:00Z', parsed_items: [] },
    { status: 'Cancelled', total: 900, delivery_charge: 0, created_at: '2026-06-05T06:00:00Z', parsed_items: [] },
  ]
})

describe('saveMonthEndBalance', () => {
  it("locks the month's figures, by Nepal month, with the balance", async () => {
    expect(await saveMonthEndBalance('2026-06', 5000, 50)).toBeNull()
    expect(month('2026-06')).toMatchObject({ revenue: 1000, expenses: 450, profit: 550, closing_balance: 5000, opening_balance: null, balance_as_of: '2026-06-30T12:00:00Z' })
  })
  it('corrects only the balance the second time, and carries it to the next month', async () => {
    await saveMonthEndBalance('2026-07', 9000)
    await saveMonthEndBalance('2026-06', 5000)
    expect(month('2026-07')).toMatchObject({ opening_balance: 5000 })
    tables.expenses.push({ amount: 999, expense_date: '2026-06-20', category: null })
    await saveMonthEndBalance('2026-06', 5200)
    expect(tables.monthly_statements).toHaveLength(2)
    expect(month('2026-06')).toMatchObject({ closing_balance: 5200, expenses: 400 })
    expect(month('2026-07')).toMatchObject({ opening_balance: 5200 })
  })
  it('refuses a month that has not ended, and amounts that are not numbers', async () => {
    expect(await saveMonthEndBalance('2999-01', 1)).toMatch(/ended/)
    expect(await saveMonthEndBalance('2026-13', 1)).toMatch(/month/)
    expect(await saveMonthEndBalance('2026-06', NaN)).toMatch(/number/)
    expect(tables.monthly_statements).toHaveLength(0)
  })
})
