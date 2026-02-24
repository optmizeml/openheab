/**
 * Run gate tests one file per process to avoid OOM on low-memory machines.
 * Each file gets a fresh Node process so memory does not accumulate.
 */
import { spawnSync } from 'child_process'
import { join } from 'path'

const GATE_FILES = [
  'tests/trust/task-type-gate-paths.test.ts',
  'tests/trust/task-filter.test.ts',
  'tests/trust/email-guarantee.test.ts',
  'tests/trust/governor.test.ts',
  'tests/trust/execution-governor.test.ts',
  'tests/trust/smoke.test.ts',
  'tests/contracts/api-routes.test.ts',
  'tests/contracts/goals-api.test.ts',
  'tests/boundaries/server-only-imports.test.ts',
  'tests/execution/proof-required.test.ts',
  'tests/execution/resume-idempotency.test.ts',
  'tests/execution/voice-proof.test.ts',
  'tests/routing/user-reported-regressions.test.ts',
]

const root = process.cwd()
let failed = 0
for (const file of GATE_FILES) {
  const result = spawnSync(
    'npx',
    ['vitest', 'run', '--config', 'vitest.gate.config.ts', '--reporter=dot', file],
    {
      cwd: root,
      stdio: 'inherit',
      env: { ...process.env, NODE_OPTIONS: '--max-old-space-size=1024' },
    }
  )
  if (result.status !== 0) {
    failed++
    console.error(`[gate] FAILED: ${file}`)
    process.exitCode = 1
  }
}
if (failed > 0) {
  process.exit(1)
}
console.log(`[gate] All ${GATE_FILES.length} files passed.`)
