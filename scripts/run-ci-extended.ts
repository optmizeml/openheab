#!/usr/bin/env tsx
/**
 * CI Extended Tests (Tier 2) — Run in CI nightly OR separate workflow.
 * 
 * Includes:
 * - Large certification suites
 * - 1000-prompt eval harness
 * - Swarm eval datasets
 * - Research hallucination harness
 * - Heavy, long, or model-dependent tests that are still deterministic
 * 
 * These tests verify correctness but are too slow/heavy for every PR.
 */

import { spawnSync } from 'child_process'
import { join } from 'path'

const CI_EXTENDED_FILES = [
  // Certification suites
  'tests/certification/index.test.ts',
  'tests/certification/security-certification.test.ts',
  'tests/certification/trust-certification.test.ts',
  'tests/certification-flow.test.ts',
  'tests/certification-suite-phase-k-expanded.test.ts',
  
  // Eval harnesses
  'tests/certification/1000-prompt-suite.test.ts',
  
  // Expanded suites
  'tests/certification-expanded.test.ts',
  
  // Model router cost (deterministic but heavy)
  'tests/model-router-cost.test.ts',
  
  // Multi-model orchestration (deterministic mocks)
  'tests/multi-model-orchestration.test.ts',
  
  // Personal OS (if deterministic)
  'tests/personal-os.test.ts',
  'tests/personal-os-unification.test.ts',
  
  // Enterprise/teams (if deterministic)
  'tests/enterprise-teams-prod.test.ts',
  
  // Local operator (if deterministic)
  'tests/local-operator-prod.test.ts',
  
  // Video processing (if deterministic)
  'tests/video-processing.test.ts',
  
  // Secrets vault
  'tests/secrets-vault-policy.test.ts',
]

const root = process.cwd()
const args = ['vitest', 'run', ...CI_EXTENDED_FILES]

console.log('[CI EXTENDED] Running', CI_EXTENDED_FILES.length, 'test files/suites...')
const result = spawnSync('npx', args, {
  cwd: root,
  stdio: 'inherit',
  env: { ...process.env, CI: 'true' },
})

if (result.status !== 0) {
  console.error('[CI EXTENDED] Some tests failed (non-blocking for deploy)')
  process.exit(1)
}

console.log('[CI EXTENDED] All tests passed')
process.exit(0)
