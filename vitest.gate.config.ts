/**
 * Gate config: lightweight, memory-safe, single fork.
 * For local "npm run test:gate" — must pass on 4–8GB RAM without OOM.
 */
import { defineConfig } from 'vitest/config'
import path from 'path'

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
    testTimeout: 15000,
    hookTimeout: 10000,
    coverage: { enabled: false },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './'),
    },
  },
})
