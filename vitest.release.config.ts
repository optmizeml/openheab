import { defineConfig } from 'vitest/config'
import path from 'path'

/**
 * Release test config: single fork + maxConcurrency 1 to avoid worker OOM.
 * Use: npm run test:release (which uses this config).
 */
export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    setupFiles: ['./tests/setup.ts'],
    pool: 'forks',
    poolOptions: {
      forks: {
        singleFork: true,
        isolate: true,
      },
    },
    testTimeout: 30000,
    hookTimeout: 30000,
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './'),
    },
  },
})
