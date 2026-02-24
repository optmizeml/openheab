#!/usr/bin/env tsx
/**
 * Launch Sequence + Validation Gauntlet. Single command: ship:check.
 * Runs in order, fail-fast:
 *   (1) guard:execution  (2) db:verify  (3) build  (4) test:core  (5) test:launch  (6) smoke
 * test:launch runs via deterministic shards (run-vitest-shards.ts) to avoid OOM.
 * Smoke runs without SMOKE_TOKEN/SMOKE_ORG_ID (unauth mode). Set BASE_URL or APP_URL for smoke target.
 */

import { execSync } from 'child_process'

const STEPS: { name: string; script: string; optional?: boolean }[] = [
  { name: 'guard:execution', script: 'npm run guard:execution' },
  { name: 'db:verify', script: 'npm run db:verify', optional: process.env.SKIP_DB_VERIFY === '1' },
  { name: 'build', script: 'npm run build' },
  { name: 'test:core', script: 'npm run test:core' },
  { name: 'test:launch', script: 'npm run test:launch' },
  { name: 'smoke', script: 'npm run smoke', optional: process.env.SKIP_SMOKE === '1' },
]

function run(name: string, script: string): boolean {
  console.log(`\n▶ ${name}...`)
  try {
    execSync(script, { stdio: 'inherit', cwd: process.cwd() })
    console.log(`✅ ${name} passed`)
    return true
  } catch {
    console.error(`❌ ${name} failed (fail-fast)`)
    return false
  }
}

function main() {
  console.log('🚀 ship:check — Launch Sequence + Validation Gauntlet\n')
  for (const { name, script, optional } of STEPS) {
    if (optional) {
      console.log(`\n⊘ ${name} skipped`)
      continue
    }
    if (!run(name, script)) {
      process.exit(1)
    }
  }
  console.log('\n✅ ship:check passed')
  process.exit(0)
}

main()
