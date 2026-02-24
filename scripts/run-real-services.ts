#!/usr/bin/env tsx
/**
 * Real Services E2E Runner
 * Runs only when REAL_SERVICES=1. Supports --target=staging|prod.
 * Outputs REAL_EXECUTION_REPORT.<target>.md (or REAL_EXECUTION_REPORT.md if no target).
 */

import { spawnSync } from 'child_process'
import { writeFileSync } from 'fs'
import { join } from 'path'

const REQUIRED_ENV = [
  'NEXT_PUBLIC_SUPABASE_URL',
  'SUPABASE_SERVICE_ROLE_KEY',
  'GOOGLE_CLIENT_ID',
  'GOOGLE_CLIENT_SECRET',
  'STRIPE_SECRET_KEY',
  'STRIPE_WEBHOOK_SECRET',
]

/** When target=staging, require allowlisted test inbox and calendar (Phase 11) */
const STAGING_ALLOWLIST_ENV = ['REAL_TEST_EMAIL_TO', 'REAL_TEST_CALENDAR_ID']

function getTarget(): 'staging' | 'prod' | null {
  const idx = process.argv.indexOf('--target=')
  if (idx === -1) return null
  const val = process.argv[idx].split('=')[1]?.toLowerCase()
  if (val === 'staging' || val === 'prod') return val
  return null
}

function main() {
  if (process.env.REAL_SERVICES !== '1') {
    console.error('Set REAL_SERVICES=1 to run real services E2E. Skipping.')
    process.exit(0)
  }

  const target = getTarget()

  const report: string[] = []
  const start = new Date().toISOString()
  report.push('# Real Execution Report')
  if (target) report.push(`**Target:** ${target}`)
  report.push('')
  report.push(`Generated: ${start}`)
  report.push('')

  // 1) Validate required env
  const missing = REQUIRED_ENV.filter((k) => !process.env[k] || process.env[k]!.startsWith('your-'))
  if (missing.length > 0) {
    report.push('## Status: FAIL')
    report.push('')
    report.push('Missing or placeholder env: ' + missing.join(', '))
    report.push('')
    writeReport(report, target)
    console.error('Missing env:', missing.join(', '))
    process.exit(1)
  }
  if (target === 'staging') {
    const missingAllowlist = STAGING_ALLOWLIST_ENV.filter((k) => !process.env[k]?.trim())
    if (missingAllowlist.length > 0) {
      report.push('## Status: FAIL')
      report.push('')
      report.push('Staging allowlist required: ' + missingAllowlist.join(', '))
      report.push('')
      writeReport(report, target)
      console.error('Missing staging env:', missingAllowlist.join(', '))
      process.exit(1)
    }
  }
  report.push('## Env: OK')
  report.push('')

  // 2) Migrations check
  const migrate = spawnSync('npm', ['run', 'verify:migrations'], {
    encoding: 'utf-8',
    stdio: 'pipe',
    cwd: process.cwd(),
  })
  if (migrate.status !== 0) {
    report.push('## Migrations: FAIL')
    report.push('')
    report.push('```')
    report.push(migrate.stderr || migrate.stdout || '')
    report.push('```')
    report.push('')
    writeReport(report, target)
    process.exit(1)
  }
  report.push('## Migrations: OK')
  report.push('')

  // 3) Run e2e-real tests (REAL_SERVICES=1 already set)
  const testResult = spawnSync(
    'npx',
    ['vitest', 'run', 'tests/e2e-real/', '--reporter=verbose'],
    {
      encoding: 'utf-8',
      stdio: 'pipe',
      cwd: process.cwd(),
      env: { ...process.env, REAL_SERVICES: '1' },
    }
  )
  const passed = testResult.status === 0
  report.push('## Real E2E Tests: ' + (passed ? 'PASS' : 'FAIL'))
  report.push('')
  report.push('```')
  report.push(testResult.stdout || '')
  if (testResult.stderr) report.push(testResult.stderr)
  report.push('```')
  report.push('')
  report.push('## Proof verification')
  report.push('- **step_contract proof:** trace payload from events with step_contract (tests/e2e-real/browser-smoke.test.ts)')
  report.push('- **browser smoke proof:** url + screenshot/dom in proof anchors (tests/e2e-real/browser-smoke.test.ts)')
  report.push('- **introspection durability proof:** requestId confirmed in DB — create row, select by id, assert expires_at in future, cleanup (tests/e2e-real/introspection-durable.smoke.test.ts)')
  report.push('- Proof bundle format: tests/e2e-real/proof-bundle-format.test.ts')
  report.push('- Anchor assertions (id/link/receipt): tests/e2e-real/real-execution.test.ts')
  report.push('')

  writeReport(report, target)

  if (target === 'staging' && passed) {
    const certResult = spawnSync('npx', ['tsx', 'scripts/staging-cert-anchors.ts'], {
      encoding: 'utf-8',
      stdio: 'pipe',
      cwd: process.cwd(),
      env: process.env,
    })
    if (certResult.stdout) console.log(certResult.stdout)
    if (certResult.stderr) console.error(certResult.stderr)
  }

  console.log(testResult.stdout || '')
  if (testResult.stderr) console.error(testResult.stderr)
  process.exit(passed ? 0 : 1)
}

function writeReport(lines: string[], target: 'staging' | 'prod' | null) {
  const base = target ? `REAL_EXECUTION_REPORT.${target}.md` : 'REAL_EXECUTION_REPORT.md'
  const outPath = join(process.cwd(), base)
  writeFileSync(outPath, lines.join('\n'), 'utf-8')
  console.log('Wrote', outPath)
}

main()
