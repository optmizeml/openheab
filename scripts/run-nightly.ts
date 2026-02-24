#!/usr/bin/env tsx
/**
 * Nightly Tests (Tier 3) — Model-dependent or expensive.
 * 
 * Includes:
 * - Tests that call OpenAI/Anthropic/Google APIs
 * - Long-run reliability tests
 * - Load or soak tests
 * - Research experiments
 * 
 * These run nightly, not on every PR or deploy.
 */

import { spawnSync } from 'child_process'
import { join } from 'path'

const NIGHTLY_FILES = [
  // Research runtime (model calls)
  'tests/research-runtime.test.ts',
  
  // Retention loop (if it makes real API calls)
  'tests/retention-loop-prod.test.ts',
  
  // Intent shape (if model-dependent)
  'tests/intent-shape.test.ts',
  
  // Any test that requires real API keys
  // (Add more as identified)
]

const root = process.cwd()
const args = ['vitest', 'run', ...NIGHTLY_FILES]

console.log('[NIGHTLY] Running', NIGHTLY_FILES.length, 'test files/suites...')
console.log('[NIGHTLY] These tests may require API keys and are run nightly only.')

const result = spawnSync('npx', args, {
  cwd: root,
  stdio: 'inherit',
  env: { ...process.env, CI: 'true' },
})

if (result.status !== 0) {
  console.error('[NIGHTLY] Some tests failed (non-blocking for deploy)')
  process.exit(1)
}

console.log('[NIGHTLY] All tests passed')
process.exit(0)
