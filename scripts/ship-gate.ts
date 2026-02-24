/**
 * Ship Gate — Local (fast, deterministic) vs CI (full + E2E).
 * Local: lint, typecheck, build, test:gate. No E2E (optional: run npm run e2e separately).
 * CI: same + E2E always. Full test suite (test:ci) runs via workflow shards (test:ci:shard).
 */

import { execSync } from 'child_process'
import { writeFileSync } from 'fs'
import { join } from 'path'

const isCI = process.env.CI === 'true' || process.env.CI === '1'

interface CheckResult {
  name: string
  passed: boolean
  duration: number
  output?: string
  error?: string
}

const results: CheckResult[] = []
const startTime = Date.now()

function runCheck(name: string, command: string, env?: Record<string, string>): CheckResult {
  const checkStart = Date.now()
  console.log(`\n[SHIP GATE] ${name}`)
  console.log(`  Command: ${command}\n`)
  try {
    const output = execSync(command, {
      encoding: 'utf-8',
      stdio: 'pipe',
      cwd: process.cwd(),
      env: { ...process.env, ...env },
    })
    const duration = Date.now() - checkStart
    console.log(`  ✅ PASSED (${duration}ms)`)
    return { name, passed: true, duration, output: output.substring(0, 800) }
  } catch (error: any) {
    const duration = Date.now() - checkStart
    console.log(`  ❌ FAILED (${duration}ms)`)
    return {
      name,
      passed: false,
      duration,
      error: error.message || String(error),
      output: error.stdout?.substring(0, 800) || '',
    }
  }
}

// 1) Lint
results.push(runCheck('Lint', 'npm run lint'))
if (!results[results.length - 1].passed) {
  console.error('\n❌ SHIP GATE FAILED: Lint')
  writeReport()
  process.exit(1)
}

// 2) Typecheck
results.push(runCheck('Typecheck', 'npm run typecheck'))
if (!results[results.length - 1].passed) {
  console.error('\n❌ SHIP GATE FAILED: Typecheck')
  writeReport()
  process.exit(1)
}

// 3) Build
results.push(runCheck('Build', 'npm run build'))
if (!results[results.length - 1].passed) {
  console.error('\n❌ SHIP GATE FAILED: Build')
  writeReport()
  process.exit(1)
}

// 4) Tests: local = gate only (low memory); CI = gate + CI core (blocking)
results.push(runCheck('Tests (gate)', 'npm run test:gate'))
if (!results[results.length - 1].passed) {
  console.error('\n❌ SHIP GATE FAILED: test:gate')
  writeReport()
  process.exit(1)
}

// 5) CI Core tests: CI only (Tier 1 - blocking for deploy)
if (isCI) {
  results.push(runCheck('Tests (CI core)', 'npm run test:ci:core'))
  if (!results[results.length - 1].passed) {
    console.error('\n❌ SHIP GATE FAILED: test:ci:core')
    writeReport()
    process.exit(1)
  }
} else {
  results.push({
    name: 'Tests (CI core)',
    passed: true,
    duration: 0,
    output: 'Skipped (local). CI runs test:ci:core always.',
  })
}

// 6) E2E: CI only (local can run npm run e2e separately)
if (isCI) {
  results.push(runCheck('E2E', 'npm run e2e'))
  if (!results[results.length - 1].passed) {
    console.error('\n❌ SHIP GATE FAILED: E2E')
    writeReport()
    process.exit(1)
  }
} else {
  results.push({
    name: 'E2E',
    passed: true,
    duration: 0,
    output: 'Skipped (local). Run npm run e2e for E2E verification. CI runs E2E always.',
  })
}

function writeReport() {
  const totalDuration = Date.now() - startTime
  const allPassed = results.every((r) => r.passed)
  const report = `# Launch Status

**Generated:** ${new Date().toISOString()}
**Environment:** ${isCI ? 'CI' : 'Local'}
**Total Duration:** ${totalDuration}ms
**Status:** ${allPassed ? '✅ PASSED' : '❌ FAILED'}

## Checks

${results.map((r) => `
### ${r.name}
- **Status:** ${r.passed ? '✅ PASSED' : '❌ FAILED'}
- **Duration:** ${r.duration}ms
${r.error ? `- **Error:** \`\`\`\n${r.error}\n\`\`\`` : ''}
${r.output ? `- **Output (excerpt):** \`\`\`\n${r.output.substring(0, 400)}\n\`\`\`` : ''}
`).join('\n')}

## Summary

- **Total:** ${results.length}
- **Passed:** ${results.filter((r) => r.passed).length}
- **Failed:** ${results.filter((r) => !r.passed).length}

${allPassed ? '✅ Gate passed. Ready for next step (CI: run test:ci shards; deploy: run verify:prod + deploy).' : '❌ Fix failures before shipping.'}
`
  const path = join(process.cwd(), 'LAUNCH_STATUS.md')
  writeFileSync(path, report)
  console.log('\n' + '='.repeat(60))
  console.log(report)
  console.log('='.repeat(60))
}

writeReport()
const allPassed = results.every((r) => r.passed)
if (!allPassed) {
  process.exit(1)
}
console.log('\n✅ SHIP GATE PASSED')
process.exit(0)
