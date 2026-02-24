#!/usr/bin/env tsx
/**
 * CI failure triage: run sharded suite, collect failures, categorize, emit docs/CI_FAILURES_TODO.md.
 * Usage: npx tsx scripts/triage-ci-failures.ts [SHARD_TOTAL]
 * Default SHARD_TOTAL=4. Set TRIAGE_SKIP_RUN=1 to only regenerate report from existing tmp/ci-shard-*.json.
 */

import { readdirSync, statSync, existsSync, readFileSync, writeFileSync, mkdirSync } from 'fs'
import { join } from 'path'
import { spawnSync } from 'child_process'

const root = process.cwd()
const testsDir = join(root, 'tests')
const tmpDir = join(root, 'tmp')
const docsDir = join(root, 'docs')

function collectTestFiles(dir: string): string[] {
  const files: string[] = []
  try {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name)
      const stat = statSync(full)
      if (stat.isDirectory() && !name.startsWith('.') && name !== 'node_modules' && name !== 'e2e') {
        files.push(...collectTestFiles(full))
      } else if (stat.isFile() && (name.endsWith('.test.ts') || name.endsWith('.test.tsx'))) {
        files.push(full)
      }
    }
  } catch {
    // ignore
  }
  return files
}

const hash = (s: string) => {
  let h = 0
  for (let i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0
  return h >>> 0
}

interface VitestJsonOutput {
  numFailedTests?: number
  testResults?: Array<{
    name: string
    testFilePath?: string
    status: string
    assertionResults?: Array<{
      fullName: string
      status: string
      failureMessages?: string[]
    }>
    tests?: Array<{ name: string; status: string; errors?: Array<{ message?: string; stack?: string }> }>
  }>
}

type Category = 'A_stale_expectation' | 'B_product_bug' | 'C_mock_hoisting' | 'D_flake_timing' | 'E_worker_crash'

function categorizeFailure(filePath: string, testName: string, errorMessage: string, stack?: string): Category {
  const msg = (errorMessage + ' ' + (stack || '')).toLowerCase()
  if (/worker exited|unhandled error|uncaught|exit unexpectedly|out of memory|eaddrnotavail/i.test(msg)) return 'E_worker_crash'
  if (/expected.*received|assertion|toBe\(|toEqual|expect\(.*\)\.(toBe|toEqual)/i.test(msg) && /null|undefined|UNCLEAR_INTENT|riskReasonCode/i.test(msg)) return 'A_stale_expectation'
  if (/cannot find module|require\(|vi\.mock|hoist|dynamic import/i.test(msg)) return 'C_mock_hoisting'
  if (/timeout|timers still running|open handles|econnrefused|eaddrinuse/i.test(msg)) return 'D_flake_timing'
  if (/mock|supabase.*from|choices.*undefined|fetch failed/i.test(msg)) return 'C_mock_hoisting'
  if (/riskReasonCode|risk_level|policy|TRUST|execution/i.test(msg)) return 'B_product_bug'
  return 'A_stale_expectation'
}

function runShard(shardIndex: number, shardTotal: number): boolean {
  const allFiles = collectTestFiles(testsDir).sort()
  const shardFiles = allFiles.filter((f) => hash(f) % shardTotal === shardIndex)
  if (shardFiles.length === 0) return true
  const outPath = join(tmpDir, `ci-shard-${shardIndex}.json`)
  const result = spawnSync('npx', ['vitest', 'run', '--reporter=json', `--outputFile=${outPath}`, ...shardFiles], {
    cwd: root,
    stdio: 'pipe',
    env: { ...process.env, CI: 'true', NODE_OPTIONS: process.env.NODE_OPTIONS || '--max-old-space-size=4096' },
    timeout: 120_000,
  })
  return result.status === 0
}

function loadShardResults(shardTotal: number): Array<{ file: string; test: string; message: string; stack?: string; category: Category }> {
  const entries: Array<{ file: string; test: string; message: string; stack?: string; category: Category }> = []
  for (let i = 0; i < shardTotal; i++) {
    const path = join(tmpDir, `ci-shard-${i}.json`)
    if (!existsSync(path)) continue
    try {
      const data = JSON.parse(readFileSync(path, 'utf-8')) as VitestJsonOutput
      for (const suite of data.testResults || []) {
        const filePath = suite.testFilePath || suite.name || ''
        // Vitest json: assertionResults with failureMessages
        for (const a of suite.assertionResults || []) {
          if (a.status !== 'failed' || !a.failureMessages?.length) continue
          const message = a.failureMessages[0] || 'Unknown'
          const category = categorizeFailure(filePath, a.fullName, message, undefined)
          entries.push({
            file: filePath,
            test: a.fullName,
            message: message.split('\n')[0]?.slice(0, 200) || message,
            category,
          })
        }
        // Legacy: tests with errors
        for (const t of suite.tests || []) {
          if (t.status !== 'failed' || !t.errors?.length) continue
          const err = t.errors[0]
          const message = err.message || 'Unknown'
          const category = categorizeFailure(filePath, t.name, message, err.stack)
          entries.push({
            file: filePath,
            test: t.name,
            message: message.split('\n')[0]?.slice(0, 200) || message,
            stack: err.stack,
            category,
          })
        }
      }
    } catch {
      // ignore parse errors
    }
  }
  return entries
}

function main() {
  const shardTotal = Math.max(1, parseInt(process.env.SHARD_TOTAL || process.argv[2] || '4', 10))
  mkdirSync(tmpDir, { recursive: true })
  mkdirSync(docsDir, { recursive: true })

  if (process.env.TRIAGE_SKIP_RUN !== '1') {
    console.log('[TRIAGE] Running', shardTotal, 'shards...')
    for (let i = 0; i < shardTotal; i++) {
      console.log('[TRIAGE] Shard', i + 1, '/', shardTotal)
      runShard(i, shardTotal)
    }
  }

  const failures = loadShardResults(shardTotal)
  const byCategory: Record<Category, typeof failures> = {
    A_stale_expectation: [],
    B_product_bug: [],
    C_mock_hoisting: [],
    D_flake_timing: [],
    E_worker_crash: [],
  }
  for (const f of failures) byCategory[f.category].push(f)

  const priorityOrder: Category[] = ['E_worker_crash', 'B_product_bug', 'C_mock_hoisting', 'A_stale_expectation', 'D_flake_timing']
  const lines: string[] = [
    '# CI Failures Triage (TODO)',
    '',
    `**Generated:** ${new Date().toISOString()}`,
    `**Total failures:** ${failures.length}`,
    '',
    '## Fix order',
    '1. **E) Worker crash** – P0',
    '2. **B) Product/TRUST logic** – security/safety',
    '3. **C) Mock/hoisting** – test env',
    '4. **A) Stale expectations** – update tests to match policy',
    '5. **D) Flake/timing** – stabilize async/timeouts',
    '',
  ]

  for (const cat of priorityOrder) {
    const list = byCategory[cat]
    if (list.length === 0) continue
    const title = cat.replace(/_/g, ' ')
    lines.push(`## ${title} (${list.length})`)
    lines.push('')
    const byFile = new Map<string, typeof list>()
    for (const f of list) {
      const rel = f.file.replace(root, '').replace(/^\//, '')
      if (!byFile.has(rel)) byFile.set(rel, [])
      byFile.get(rel)!.push(f)
    }
    for (const [file, items] of byFile) {
      lines.push(`- \`${file}\``)
      for (const item of items) {
        lines.push(`  - ${item.test}`)
        lines.push(`    - ${item.message}`)
      }
      lines.push('')
    }
  }

  lines.push('---')
  lines.push('After fixes: re-run `npx tsx scripts/triage-ci-failures.ts` and ensure this file shows 0 failures or update to "all done".')
  writeFileSync(join(docsDir, 'CI_FAILURES_TODO.md'), lines.join('\n'))
  console.log('[TRIAGE] Wrote docs/CI_FAILURES_TODO.md —', failures.length, 'failures')
  process.exit(failures.length > 0 ? 1 : 0)
}

main()
