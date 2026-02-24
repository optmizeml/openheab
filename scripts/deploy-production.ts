#!/usr/bin/env tsx
/**
 * Production deployment (Phase 14): verify env, gate, ci core, deploy, smoke, LAUNCH_OK.md.
 * Single launch path that cannot lie: exits 0 only when truly good.
 */

import { spawnSync } from 'child_process'
import { writeFileSync } from 'fs'
import { join } from 'path'

const DEPLOYMENT_REPORT_PATH = join(process.cwd(), 'DEPLOYMENT_REPORT.md')
const LAUNCH_OK_PATH = join(process.cwd(), 'LAUNCH_OK.md')
const REPORT_LINES: string[] = []
let launchOkLines: string[] = []
let lastVersion: { sha?: string; buildTime?: string } = {}
let lastHealthz = false
let lastReadyz = false
let baseUrl = ''

function log(msg: string) {
  console.log(msg)
  REPORT_LINES.push(msg)
}

function run(cmd: string, args: string[], env?: Record<string, string>): { ok: boolean; out: string } {
  const r = spawnSync(cmd, args, {
    encoding: 'utf-8',
    cwd: process.cwd(),
    env: env ? { ...process.env, ...env } : process.env,
  })
  return { ok: r.status === 0, out: (r.stdout || '') + (r.stderr || '') }
}

async function fetchJson(url: string): Promise<{ ok: boolean; status: number; json?: any }> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(10000) })
    const json = await res.json().catch(() => ({}))
    return { ok: res.ok, status: res.status, json }
  } catch (e: any) {
    return { ok: false, status: 0, json: { error: e?.message } }
  }
}

async function main() {
  REPORT_LINES.push('# Deployment Report')
  REPORT_LINES.push('')
  REPORT_LINES.push(`Generated: ${new Date().toISOString()}`)
  REPORT_LINES.push('')

  // 0) Require app URL (Phase 15 + 19: no launch without URL)
  baseUrl = (process.env.NEXT_PUBLIC_APP_URL || '').replace(/\/$/, '')
  if (!baseUrl) {
    log('❌ NEXT_PUBLIC_APP_URL is required. Set it to your production URL (e.g. https://app.example.com).')
    writeReport()
    process.exit(1)
  }

  // 1) verify:prod-env
  log('## 1. Verify production env')
  const envResult = run('npx', ['tsx', 'scripts/verify-prod-env.ts'])
  if (!envResult.ok) {
    log('❌ verify:prod-env FAILED')
    log('```')
    log(envResult.out)
    log('```')
    writeReport()
    process.exit(1)
  }
  log('✅ verify:prod-env passed')
  log('')

  // 1b) Launch Blockers Gate
  log('## 1b. Launch Blockers Gate')
  const blockersResult = run('npx', ['tsx', 'scripts/assert-launch-blockers-green.ts'])
  if (!blockersResult.ok) {
    log('❌ assert-launch-blockers-green FAILED')
    log('```')
    log(blockersResult.out)
    log('```')
    writeReport()
    process.exit(1)
  }
  log('✅ Launch blockers gate passed')
  log('')

  // 2) test:gate
  log('## 2. Test gate')
  const gateResult = run('npm', ['run', 'test:gate'])
  if (!gateResult.ok) {
    log('❌ test:gate FAILED')
    log('```')
    log(gateResult.out.slice(-2000))
    log('```')
    writeReport()
    process.exit(1)
  }
  log('✅ test:gate passed')
  log('')

  // 3) test:ci:core
  log('## 3. CI core tests')
  const coreResult = run('npm', ['run', 'test:ci:core'])
  if (!coreResult.ok) {
    log('❌ test:ci:core FAILED')
    log('```')
    log(coreResult.out.slice(-2000))
    log('```')
    writeReport()
    process.exit(1)
  }
  log('✅ test:ci:core passed')
  log('')

  // 4) Deploy
  log('## 4. Deploy (Vercel)')
  const deployResult = run('npx', ['vercel', '--prod', '--yes'])
  if (!deployResult.ok) {
    log('❌ Deploy FAILED')
    log('```')
    log(deployResult.out.slice(-3000))
    log('```')
    writeReport()
    process.exit(1)
  }
  log('✅ Deploy completed')
  log('')

  // 5) Post-deploy: healthz, readyz, version, smoke, proof pack
  baseUrl = (process.env.NEXT_PUBLIC_APP_URL || '').replace(/\/$/, '')
  {
    log('## 5. Post-deploy checks')
    const healthz = await fetchJson(`${baseUrl}/api/healthz`)
    const readyz = await fetchJson(`${baseUrl}/api/readyz`)
    const version = await fetchJson(`${baseUrl}/api/version`)
    lastHealthz = healthz.ok
    lastReadyz = readyz.ok
    if (version.json) lastVersion = { sha: version.json.sha, buildTime: version.json.buildTime }
    log(`- /api/healthz: ${healthz.ok ? '✅' : '❌'} ${healthz.status}`)
    log(`- /api/readyz: ${readyz.ok ? '✅' : '❌'} ${readyz.status}`)
    log(`- /api/version: ${version.ok ? '✅' : '❌'} ${version.status}`)
    if (version.json) {
      log(`  - sha: ${version.json.sha || '—'}, buildTime: ${version.json.buildTime || '—'}`)
    }
    if (!healthz.ok || !readyz.ok) {
      log('')
      log('❌ Post-deploy checks failed')
      writeReport()
      process.exit(1)
    }

    // 6) Smoke:prod automatically (Phase 14)
    log('')
    log('## 6. Smoke (prod)')
    const smokeResult = run('npm', ['run', 'smoke:prod'], { PROD_URL: baseUrl })
    if (!smokeResult.ok) {
      log('❌ smoke:prod FAILED')
      log('```')
      log(smokeResult.out.slice(-1500))
      log('```')
      writeReport()
      process.exit(1)
    }
    log('✅ smoke:prod passed')

    // 6b) Proof pack with LAUNCH_REQUIRE_PROOF=1 (Phase 15 + 19: no proof = no launch)
    log('')
    log('## 6b. Proof pack (LAUNCH_REQUIRE_PROOF=1)')
    const proofResult = run('npx', ['tsx', 'scripts/export-proof-pack.ts', '--launch-require-proof'], { LAUNCH_REQUIRE_PROOF: '1' })
    if (!proofResult.ok) {
      log('❌ proof:pack FAILED (anchors required: gmail + calendar + billing)')
      log('```')
      log(proofResult.out.slice(-1000))
      log('```')
      log('No proof = no launch. Run REAL_SERVICES=1 npm run test:real-services -- --target=staging first.')
      writeReport()
      process.exit(1)
    }
    log('✅ proof:pack passed (anchors present)')
  }

  // 7) Write LAUNCH_OK.md (Phase 14)
  launchOkLines.push('# LAUNCH_OK')
  launchOkLines.push('')
  launchOkLines.push(`Generated: ${new Date().toISOString()}`)
  launchOkLines.push('')
  launchOkLines.push('## Version / SHA')
  launchOkLines.push(`- sha: ${lastVersion.sha || '—'}`)
  launchOkLines.push(`- buildTime: ${lastVersion.buildTime || '—'}`)
  launchOkLines.push('')
  launchOkLines.push('## Health')
  launchOkLines.push(`- healthz: ${lastHealthz ? 'OK' : '—'}`)
  launchOkLines.push(`- readyz: ${lastReadyz ? 'OK' : '—'}`)
  if (baseUrl) {
    launchOkLines.push(`- baseUrl: ${baseUrl}`)
  }
  launchOkLines.push('')
  launchOkLines.push('## Links')
  launchOkLines.push('- Proof pack: `PROOF_PACK.md` (run `npm run proof:pack` after real-services)')
  launchOkLines.push('- Go-live checklist: `docs/GO_LIVE_CHECKLIST.md`')
  launchOkLines.push('- Investor demo: see docs/GO_LIVE_CHECKLIST.md § Investor demo script')
  launchOkLines.push('')
  launchOkLines.push('## Kill switch drill')
  launchOkLines.push('1. Start a goal execution from /app.')
  launchOkLines.push('2. Click **Stop All** (global kill).')
  launchOkLines.push('3. Confirm execution stops within <2s and run status is paused.')
  launchOkLines.push('4. Optionally: `POST /api/execution/global-kill` and confirm 200 and stopped count.')
  launchOkLines.push('')
  writeFileSync(LAUNCH_OK_PATH, launchOkLines.join('\n'), 'utf-8')
  log('Wrote LAUNCH_OK.md')

  log('')
  log('## Summary')
  log('✅ Deployment completed successfully.')
  log('')
  writeReport()
  process.exit(0)
}

function writeReport() {
  writeFileSync(DEPLOYMENT_REPORT_PATH, REPORT_LINES.join('\n'), 'utf-8')
  console.log('Wrote', DEPLOYMENT_REPORT_PATH)
}

main().catch((e) => {
  REPORT_LINES.push('')
  REPORT_LINES.push('## Error')
  REPORT_LINES.push(String(e?.message || e))
  writeReport()
  process.exit(1)
})
