#!/usr/bin/env tsx
/**
 * Staging launch (Phase 19): deploy to staging, run real-services cert, proof pack, smoke.
 * Outputs STAGING_OK.md when all pass.
 */

import { spawnSync } from 'child_process'
import { writeFileSync } from 'fs'
import { join } from 'path'

const STAGING_OK_PATH = join(process.cwd(), 'STAGING_OK.md')
const lines: string[] = []

function log(msg: string) {
  console.log(msg)
  lines.push(msg)
}

function run(cmd: string, args: string[], env?: Record<string, string>): { ok: boolean; out: string } {
  const r = spawnSync(cmd, args, {
    encoding: 'utf-8',
    cwd: process.cwd(),
    env: env ? { ...process.env, ...env } : process.env,
  })
  return { ok: r.status === 0, out: (r.stdout || '') + (r.stderr || '') }
}

async function main() {
  lines.push('# STAGING_OK')
  lines.push('')
  lines.push(`Generated: ${new Date().toISOString()}`)
  lines.push('')

  const stagingUrl = (process.env.NEXT_PUBLIC_APP_URL || process.env.VERCEL_URL || '').replace(/\/$/, '')
  if (!stagingUrl) {
    log('❌ Set NEXT_PUBLIC_APP_URL or VERCEL_URL for staging.')
    writeFileSync(STAGING_OK_PATH, lines.join('\n'), 'utf-8')
    process.exit(1)
  }

  log('## 0. Launch blockers gate (verify-prod-env + Stripe + OAuth)')
  const blockersResult = run('npx', ['tsx', 'scripts/assert-launch-blockers-green.ts'])
  if (!blockersResult.ok) {
    log('❌ assert-launch-blockers-green FAILED')
    log(blockersResult.out.slice(-1000))
    writeFileSync(STAGING_OK_PATH, lines.join('\n'), 'utf-8')
    process.exit(1)
  }
  log('✅ Launch blockers gate passed')
  log('')

  log('## 0b. Test gate + CI core')
  const gateResult = run('npm', ['run', 'test:gate'])
  if (!gateResult.ok) {
    log('❌ test:gate FAILED')
    log(gateResult.out.slice(-1000))
    writeFileSync(STAGING_OK_PATH, lines.join('\n'), 'utf-8')
    process.exit(1)
  }
  log('✅ test:gate passed')
  const coreResult = run('npm', ['run', 'test:ci:core'])
  if (!coreResult.ok) {
    log('❌ test:ci:core FAILED')
    log(coreResult.out.slice(-1000))
    writeFileSync(STAGING_OK_PATH, lines.join('\n'), 'utf-8')
    process.exit(1)
  }
  log('✅ test:ci:core passed')
  log('')

  log('## 1. Deploy (preview/staging)')
  const deployResult = run('npx', ['vercel', '--yes'])
  if (!deployResult.ok) {
    log('❌ Deploy FAILED')
    log(deployResult.out.slice(-1500))
    writeFileSync(STAGING_OK_PATH, lines.join('\n'), 'utf-8')
    process.exit(1)
  }
  log('✅ Deploy completed')
  log('')

  log('## 2. Real-services certification (staging)')
  const realResult = run('npm', ['run', 'test:real-services', '--', '--target=staging'], { REAL_SERVICES: '1' })
  if (!realResult.ok) {
    log('❌ Real-services cert FAILED')
    log(realResult.out.slice(-1500))
    writeFileSync(STAGING_OK_PATH, lines.join('\n'), 'utf-8')
    process.exit(1)
  }
  log('✅ Real-services cert passed')
  log('')

  log('## 2b. Investor demo guarantee (step_contract + trace + introspection durable)')
  const guaranteeResult = run('npx', [
    'vitest',
    'run',
    'tests/trust/step-contracts.no-drift.test.ts',
    'tests/trust/trace-includes-contract-no-secrets.test.ts',
    'tests/browser/introspection-request-durable.test.ts',
  ])
  if (!guaranteeResult.ok) {
    log('❌ Demo guarantee tests FAILED (step_contract, trace contract, introspection DB)')
    log(guaranteeResult.out.slice(-1500))
    writeFileSync(STAGING_OK_PATH, lines.join('\n'), 'utf-8')
    process.exit(1)
  }
  log('✅ Demo guarantee tests passed')
  log('')

  log('## 3. Proof pack')
  const proofResult = run('npx', ['tsx', 'scripts/export-proof-pack.ts', '--launch-require-proof'], { LAUNCH_REQUIRE_PROOF: '1' })
  if (!proofResult.ok) {
    log('❌ Proof pack FAILED (anchors required)')
    log(proofResult.out.slice(-500))
    writeFileSync(STAGING_OK_PATH, lines.join('\n'), 'utf-8')
    process.exit(1)
  }
  log('✅ Proof pack passed')
  log('')

  log('## 4. Smoke')
  const smokeResult = run('npm', ['run', 'smoke:prod'], { PROD_URL: stagingUrl })
  if (!smokeResult.ok) {
    log('❌ Smoke FAILED')
    log(smokeResult.out.slice(-500))
    writeFileSync(STAGING_OK_PATH, lines.join('\n'), 'utf-8')
    process.exit(1)
  }
  log('✅ Smoke passed')
  log('')

  lines.push('## Anchors')
  lines.push('See REAL_EXECUTION_REPORT.staging.md and PROOF_PACK.md.')
  lines.push('')
  writeFileSync(STAGING_OK_PATH, lines.join('\n'), 'utf-8')
  console.log('Wrote', STAGING_OK_PATH)
  process.exit(0)
}

main().catch((e) => {
  lines.push('')
  lines.push('## Error')
  lines.push(String(e?.message || e))
  writeFileSync(STAGING_OK_PATH, lines.join('\n'), 'utf-8')
  process.exit(1)
})
