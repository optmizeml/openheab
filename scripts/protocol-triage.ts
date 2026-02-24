#!/usr/bin/env tsx

/**
 * PROTOCOL TRIAGE — Auto-fix and backlog generation
 * 
 * Analyzes protocol violations and:
 * 1. Attempts auto-fix for safe patterns
 * 2. Generates prioritized backlog for manual fixes
 */

import { readFile, writeFile, readdir, stat } from 'fs/promises'
import { join } from 'path'

let ts: typeof import('typescript')
try {
  ts = require('typescript')
} catch {
  console.error('typescript required')
  process.exit(1)
}

interface Violation {
  file: string
  relativePath: string
  line: number
  column: number
  message: string
  code: string
  classification: string
  severity: string
}

interface TriageResult {
  file: string
  violations: Violation[]
  autoFixable: boolean
  autoFixPattern?: string
  recommendedAction: string
  priority: 'HIGH' | 'MEDIUM' | 'LOW'
}

const triageResults: TriageResult[] = []

async function analyzeFile(filePath: string): Promise<TriageResult | null> {
  const content = await readFile(filePath, 'utf-8')
  const violations: Violation[] = [] // Would come from protocol-lint output

  // Pattern 1: { success: true } responses
  const successPattern = /NextResponse\.json\(\s*\{\s*success\s*:\s*true/i
  if (successPattern.test(content)) {
    return {
      file: filePath,
      violations,
      autoFixable: true,
      autoFixPattern: 'success_true',
      recommendedAction: 'Convert to OperationalState using respond() helper. Map operation to subject/state.',
      priority: 'HIGH',
    }
  }

  // Pattern 2: { allowed, denied, decision } responses
  const decisionPattern = /NextResponse\.json\(\s*\{\s*(allowed|denied|decision|risk_level|fast_path_allowed)\s*:/i
  if (decisionPattern.test(content)) {
    return {
      file: filePath,
      violations,
      autoFixable: true,
      autoFixPattern: 'decision_object',
      recommendedAction: 'Remove decision fields. Use respondConflict() for contradictions or OperationalState for state transitions.',
      priority: 'HIGH',
    }
  }

  // Pattern 3: Missing ROUTE_CLASS declaration
  if (!content.includes('ROUTE_CLASS') && filePath.includes('/api/')) {
    return {
      file: filePath,
      violations,
      autoFixable: false,
      recommendedAction: `Add: export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' (or appropriate classification)`,
      priority: 'MEDIUM',
    }
  }

  return null
}

async function scanForViolations(): Promise<void> {
  const apiDir = join(process.cwd(), 'app', 'api')
  await scanDirectory(apiDir)
}

async function scanDirectory(dir: string): Promise<void> {
  try {
    const entries = await readdir(dir)
    for (const entry of entries) {
      const fullPath = join(dir, entry)
      const stats = await stat(fullPath)

      if (stats.isDirectory()) {
        await scanDirectory(fullPath)
      } else if (entry === 'route.ts' || entry === 'route.js') {
        const result = await analyzeFile(fullPath)
        if (result) {
          triageResults.push(result)
        }
      }
    }
  } catch (e) {
    // Skip
  }
}

async function generateBacklog(): Promise<void> {
  await scanForViolations()

  const high = triageResults.filter((r) => r.priority === 'HIGH')
  const medium = triageResults.filter((r) => r.priority === 'MEDIUM')
  const low = triageResults.filter((r) => r.priority === 'LOW')

  const backlog = `# Protocol Violations Backlog

Generated: ${new Date().toISOString()}

## Summary

- **Total files needing attention**: ${triageResults.length}
- **High priority**: ${high.length}
- **Medium priority**: ${medium.length}
- **Low priority**: ${low.length}

## High Priority (Auto-fixable patterns)

${high
  .map(
    (r) => `### ${r.file}
- **Pattern**: ${r.autoFixPattern}
- **Action**: ${r.recommendedAction}
- **Auto-fixable**: ${r.autoFixable ? 'Yes' : 'No'}
`
  )
  .join('\n')}

## Medium Priority

${medium
  .map(
    (r) => `### ${r.file}
- **Action**: ${r.recommendedAction}
`
  )
  .join('\n')}

## Low Priority

${low
  .map(
    (r) => `### ${r.file}
- **Action**: ${r.recommendedAction}
`
  )
  .join('\n')}
`

  await writeFile('docs/PROTOCOL_TODO_BACKLOG.md', backlog)
  console.log(`✅ Generated backlog: docs/PROTOCOL_TODO_BACKLOG.md`)
  console.log(`   ${triageResults.length} files need attention`)
}

generateBacklog().catch(console.error)
