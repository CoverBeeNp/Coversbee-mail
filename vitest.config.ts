import { configDefaults, defineConfig } from 'vitest/config'
import path from 'node:path'

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './'),
    },
  },
  test: {
    environment: 'node',
    // Database tests have their own config: vitest.db.config.ts.
    exclude: [...configDefaults.exclude, 'supabase/tests/**'],
  },
})
