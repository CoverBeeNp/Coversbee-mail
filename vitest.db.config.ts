import { defineConfig } from 'vitest/config'

// Migration and view tests (supabase/tests). Run on a local Supabase Postgres
// when DB_TEST_URL is set, as in CI, otherwise on PGlite in memory.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['supabase/tests/**/*.test.ts'],
    testTimeout: 30_000,
    hookTimeout: 120_000,
  },
})
