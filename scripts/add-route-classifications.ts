#!/usr/bin/env tsx

/**
 * Bulk add ROUTE_CLASS to app/api routes.
 * Classification by PATH + minimal content heuristics. Skips files that already export ROUTE_CLASS.
 */

import { readFile, writeFile, readdir, stat } from 'fs/promises'
import { join } from 'path'

type RouteClass = 'EXTERNAL_PROTOCOL' | 'INTERNAL_UI' | 'EVIDENCE_INFRA' | 'INTERNAL_CONTROL'

interface ClassifyResult {
  path: string
  relativePath: string
  class: RouteClass
  triageNote?: string
  ambiguous?: boolean
}

const counts: Record<RouteClass, number> = {
  EXTERNAL_PROTOCOL: 0,
  INTERNAL_UI: 0,
  EVIDENCE_INFRA: 0,
  INTERNAL_CONTROL: 0,
}

const manualReview: string[] = []
const triageNotes: Array<{ path: string; note: string }> = []

const RECLASSIFY = process.argv.includes('--reclassify')

function classifyByPath(relativePath: string, content: string): ClassifyResult {
  const path = relativePath.replace(/\/route\.(ts|js)$/, '')

  // A) INTERNAL_UI
  if (
    path.startsWith('app/api/internal/') ||
    path.startsWith('app/api/admin/') ||
    path.startsWith('app/api/analytics/') ||
    path.startsWith('app/api/org/')
  ) {
    const hasAuth =
      /requireAuth|requireOrgMembership|getUser|auth\.getUser|supabase\.auth\.getUser/.test(content)
    const triageNote = !hasAuth ? 'missing auth guard' : undefined
    if (triageNote) triageNotes.push({ path: relativePath, note: triageNote })
    return { path: relativePath, relativePath, class: 'INTERNAL_UI', triageNote }
  }

  // B) EVIDENCE_INFRA
  if (
    path.startsWith('app/api/verify/') ||
    path.startsWith('app/api/audit/') ||
    path.startsWith('app/api/enrollment/') ||
    path.startsWith('app/api/origination/') ||
    path.startsWith('app/api/protocol/') ||
    path.includes('app/api/link/record') ||
    path.includes('app/api/settlement/reconcile')
  ) {
    return { path: relativePath, relativePath, class: 'EVIDENCE_INFRA' }
  }

  // C) INTERNAL_CONTROL
  if (
    path.startsWith('app/api/sidecar') ||
    path.startsWith('app/api/connectors') ||
    path.startsWith('app/api/cron')
  ) {
    const hasGuard =
      /CRON_SECRET|verifyDeviceToken|requireAuth|requireOrgMembership|getUser|Authorization.*Bearer/.test(
        content
      )
    const triageNote = !hasGuard ? 'missing CRON_SECRET or device token or session' : undefined
    if (triageNote) triageNotes.push({ path: relativePath, note: triageNote })
    return { path: relativePath, relativePath, class: 'INTERNAL_CONTROL', triageNote }
  }

  // D) EXTERNAL_PROTOCOL (state and other protocol truth)
  if (path.startsWith('app/api/state/')) {
    return { path: relativePath, relativePath, class: 'EXTERNAL_PROTOCOL' }
  }

  // Remaining app/api/*: INTERNAL_UI for product/backend APIs (not protocol truth)
  if (
    path.startsWith('app/api/auth/') ||
    path.startsWith('app/api/billing/') ||
    path.startsWith('app/api/beta/') ||
    path.startsWith('app/api/assignments/') ||
    path.startsWith('app/api/calendar/') ||
    path.startsWith('app/api/commands/') ||
    path.startsWith('app/api/compatibility/') ||
    path.startsWith('app/api/artifacts') ||
    path.startsWith('app/api/audio/') ||
    path.startsWith('app/api/goals') ||
    path.startsWith('app/api/execution/') ||
    path.startsWith('app/api/gmail/') ||
    path.startsWith('app/api/stripe/') ||
    path.startsWith('app/api/video/') ||
    path.startsWith('app/api/voice/') ||
    path.startsWith('app/api/notifications') ||
    path.startsWith('app/api/onboarding/') ||
    path.startsWith('app/api/referrals/') ||
    path.startsWith('app/api/proof/') ||
    path.startsWith('app/api/runs/') ||
    path.startsWith('app/api/sandbox/') ||
    path.startsWith('app/api/slack/') ||
    path.startsWith('app/api/user/') ||
    path.startsWith('app/api/version') ||
    path.startsWith('app/api/healthz') ||
    path.startsWith('app/api/readyz') ||
    path.startsWith('app/api/extension/') ||
    path.startsWith('app/api/intent/') ||
    path.startsWith('app/api/memory') ||
    path.startsWith('app/api/orchestrator/') ||
    path.startsWith('app/api/daily-summary') ||
    path.startsWith('app/api/daily-plan/') ||
    path.startsWith('app/api/delegation/') ||
    path.startsWith('app/api/developer/') ||
    path.startsWith('app/api/coverage/') ||
    path.startsWith('app/api/organizations/') ||
    path.startsWith('app/api/profile/') ||
    path.startsWith('app/api/risk/') ||
    path.startsWith('app/api/value/') ||
    path.startsWith('app/api/workspaces/') ||
    path.startsWith('app/api/webhook/') ||
    path.startsWith('app/api/conversation/') ||
    path.startsWith('app/api/demo/') ||
    path.startsWith('app/api/confidence-dial') ||
    path.startsWith('app/api/action-reversal/') ||
    path.startsWith('app/api/responsibilities/') ||
    path.startsWith('app/api/responsibility/') ||
    path.startsWith('app/api/optimizer/') ||
    path.startsWith('app/api/v1/') ||
    path.startsWith('app/api/reliability/') ||
    path.startsWith('app/api/golden-first-task') ||
    path.startsWith('app/api/explainability')
  ) {
    const hasAuth =
      /requireAuth|requireOrgMembership|getUser|auth\.getUser|KILL_SWITCH_SECRET|checkRateLimit|Authorization/.test(
        content
      )
    const triageNote = !hasAuth && !path.startsWith('app/api/auth/') ? 'missing auth guard' : undefined
    if (triageNote) triageNotes.push({ path: relativePath, note: triageNote })
    return { path: relativePath, relativePath, class: 'INTERNAL_UI', triageNote }
  }

  // authority (verify-execution etc. are evidence-like; authorize/check are protocol-adjacent)
  if (path.startsWith('app/api/authority/')) {
    return { path: relativePath, relativePath, class: 'EVIDENCE_INFRA' }
  }

  // browser, dev, monitoring
  if (
    path.startsWith('app/api/browser/') ||
    path.startsWith('app/api/dev/') ||
    path.startsWith('app/api/monitoring/')
  ) {
    return { path: relativePath, relativePath, class: 'INTERNAL_UI' }
  }

  // reliance, policy, trust, initiative, guarantees, bilateral, convergence, delegate, etc. — protocol or control
  // Default ambiguous to EXTERNAL_PROTOCOL so they must return OperationalState
  if (
    path.startsWith('app/api/reliance/') ||
    path.startsWith('app/api/policy/') ||
    path.startsWith('app/api/trust/') ||
    path.startsWith('app/api/initiative/') ||
    path.startsWith('app/api/guarantees/') ||
    path.startsWith('app/api/bilateral/') ||
    path.startsWith('app/api/convergence/') ||
    path.startsWith('app/api/delegate/') ||
    path.startsWith('app/api/expectation/') ||
    path.startsWith('app/api/ownership/') ||
    path.startsWith('app/api/distribution/') ||
    path.startsWith('app/api/preview-intent/') ||
    path.startsWith('app/api/shadow/') ||
    path.startsWith('app/api/reputation/') ||
    path.startsWith('app/api/webhook/') ||
    path.startsWith('app/api/expectation/')
  ) {
    return { path: relativePath, relativePath, class: 'EXTERNAL_PROTOCOL', ambiguous: true }
  }

  // actions, state/* already handled
  if (path.startsWith('app/api/actions/')) {
    return { path: relativePath, relativePath, class: 'EXTERNAL_PROTOCOL' }
  }

  // org/* already INTERNAL_UI; remaining generic
  if (path.startsWith('app/api/')) {
    manualReview.push(relativePath)
    return { path: relativePath, relativePath, class: 'EXTERNAL_PROTOCOL', ambiguous: true }
  }

  return { path: relativePath, relativePath, class: 'EXTERNAL_PROTOCOL', ambiguous: true }
}

async function processFile(fullPath: string, relativePath: string): Promise<boolean> {
  const content = await readFile(fullPath, 'utf-8')
  const result = classifyByPath(relativePath, content)
  if (result.ambiguous) manualReview.push(relativePath)

  const hasExisting = /export\s+const\s+ROUTE_CLASS\s*(?::\s*\w+\s*)?=\s*['"](\w+)['"]/.test(content)
  const existingClass = content.match(/ROUTE_CLASS\s*(?::\s*\w+\s*)?=\s*['"](\w+)['"]/)?.[1] as
    | RouteClass
    | undefined

  if (hasExisting && !RECLASSIFY) {
    return false
  }

  // Reclassify: only overwrite when path says INTERNAL_UI / EVIDENCE_INFRA / INTERNAL_CONTROL and file has EXTERNAL_PROTOCOL
  if (RECLASSIFY && hasExisting) {
    if (existingClass === result.class) return false
    if (result.class !== 'INTERNAL_UI' && result.class !== 'EVIDENCE_INFRA' && result.class !== 'INTERNAL_CONTROL') return false
    const newContent = content.replace(
      /export\s+const\s+ROUTE_CLASS\s*(?::\s*\w+\s*)?=\s*['"][^'"]+['"]\s*(?:as const)?/,
      `export const ROUTE_CLASS = '${result.class}' as const`
    )
    if (newContent === content) return false
    await writeFile(fullPath, newContent)
    counts[result.class]++
    return true
  }

  counts[result.class]++
  const declaration = `export const ROUTE_CLASS = '${result.class}' as const`
  const importLine = `import type { RouteClassification } from '@/lib/protocol/assert-route-classification'`

  const lines = content.split('\n')
  let lastImportIdx = -1
  for (let i = 0; i < lines.length; i++) {
    if (/^\s*import\s+/.test(lines[i])) lastImportIdx = i
  }

  const hasImport = content.includes("from '@/lib/protocol/assert-route-classification'")
  const insertIdx = lastImportIdx + 1

  const toInsert: string[] = []
  if (!hasImport) {
    toInsert.push(importLine, '')
  }
  toInsert.push(declaration)

  const newLines = [...lines]
  newLines.splice(insertIdx, 0, ...toInsert)

  await writeFile(fullPath, newLines.join('\n'))
  return true
}

async function scanDirectory(dir: string, baseDir: string): Promise<void> {
  try {
    const entries = await readdir(dir)
    for (const entry of entries) {
      const fullPath = join(dir, entry)
      const stats = await stat(fullPath)

      if (stats.isDirectory()) {
        await scanDirectory(fullPath, baseDir)
      } else if (entry === 'route.ts' || entry === 'route.js') {
        const relativePath = fullPath
          .replace(process.cwd(), '')
          .replace(/^[/\\]/, '')
          .replace(/\\/g, '/')
        const updated = await processFile(fullPath, relativePath)
        if (updated) console.log(`  Added ROUTE_CLASS: ${relativePath}`)
      }
    }
  } catch (_) {}
}

async function main() {
  console.log('Protocol: classify — bulk adding ROUTE_CLASS to app/api routes\n')

  const apiDir = join(process.cwd(), 'app', 'api')
  await scanDirectory(apiDir, 'app/api')

  console.log('\nCounts per class (inserted this run):')
  for (const [k, v] of Object.entries(counts)) {
    console.log(`  ${k}: ${v}`)
  }
  if (manualReview.length > 0) {
    console.log('\nFiles needing manual review (ambiguous paths):')
    manualReview.slice(0, 30).forEach((f) => console.log(`  ${f}`))
    if (manualReview.length > 30) console.log(`  ... and ${manualReview.length - 30} more`)
  }
  if (triageNotes.length > 0) {
    console.log('\nTriage notes (missing auth/guard):')
    triageNotes.slice(0, 15).forEach(({ path: p, note }) => console.log(`  ${p}: ${note}`))
    if (triageNotes.length > 15) console.log(`  ... and ${triageNotes.length - 15} more`)
  }
  console.log('\nDone.')
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
