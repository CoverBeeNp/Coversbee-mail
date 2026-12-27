import fs from 'node:fs'
import path from 'node:path'

// A database for the migration tests.
//
// CI sets DB_TEST_URL to a local Supabase Postgres (`supabase db start`),
// which has already applied every migration. Without it, the tests run on
// PGlite in memory, so they need no Docker: the migrations are applied here,
// skipping 0003 to 0005 and 0028, which need pg_cron, and the Supabase roles and auth
// functions they rely on are stubbed.
//
// Queries cast their results (::text, ::int, ::float8) so both drivers return
// the same JavaScript values.

export type Db = {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>
  close(): Promise<void>
}

const MIGRATIONS_DIR = path.resolve(__dirname, '../migrations')
const NEEDS_PG_CRON = /^(000[345]|0028)_/

const SUPABASE_STUBS = `
  create role anon;
  create role authenticated;
  create role service_role bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql as 'select null::uuid';
  create function auth.role() returns text language sql as 'select null::text';
`

export async function openDb(): Promise<Db> {
  const url = process.env.DB_TEST_URL
  if (url) {
    const { Client } = await import('pg')
    const client = new Client({ connectionString: url })
    await client.connect()
    return {
      query: async <T>(sql: string, params?: unknown[]) => (await client.query(sql, params)).rows as T[],
      close: () => client.end(),
    }
  }

  const { PGlite } = await import('@electric-sql/pglite')
  const db = new PGlite()
  await db.exec(SUPABASE_STUBS)
  for (const file of fs.readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.sql')).sort()) {
    if (NEEDS_PG_CRON.test(file)) continue
    await db.exec(fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8'))
  }
  return {
    query: async <T>(sql: string, params?: unknown[]) => (await db.query<T>(sql, params)).rows,
    close: () => db.close(),
  }
}

// Runs a test's inserts in a transaction that is always rolled back, so tests
// don't see each other's rows and the database is left as it was.
export async function inRollback(db: Db, run: () => Promise<void>): Promise<void> {
  await db.query('begin')
  try {
    await run()
  } finally {
    await db.query('rollback')
  }
}
