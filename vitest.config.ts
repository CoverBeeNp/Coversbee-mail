import { configDefaults, defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import path from 'node:path'

export default defineConfig({
  plugins: [react()],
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
