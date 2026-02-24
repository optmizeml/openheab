import { defineConfig } from 'vitest/config'
import path from 'path'

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    setupFiles: ['./tests/setup.ts'],
    pool: 'forks', // Use forks instead of threads to avoid memory issues
    poolOptions: {
      forks: {
        singleFork: false, // Allow multiple forks for parallel tests
        isolate: true, // Isolate each test file
      },
    },
    testTimeout: 30000, // 30 seconds
    hookTimeout: 30000, // 30 seconds
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './'),
    },
  },
})
