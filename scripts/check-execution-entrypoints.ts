#!/usr/bin/env tsx
/**
 * Repo guard: routeExecutionPlan( must only appear in:
 *   - lib/execution/safe-execute.ts (single caller)
 *   - lib/execution/router.ts (definition only)
 * Any other file is an offending entrypoint. Print offenders and exit 1.
 */

import { readFileSync, readdirSync } from 'fs'
import { join } from 'path'

const ROOT = process.cwd()

function norm(p: string): string {
  return join(ROOT, p).replace(/\\/g, '/')
}

const ALLOWLIST = new Set([
  norm('lib/execution/safe-execute.ts'),
  norm('lib/execution/router.ts'),
])

const PATTERN = /routeExecutionPlan\s*\(/

interface Offense {
  file: string
  lines: number[]
}

function isCommentOnly(line: string): boolean {
  const t = line.trim()
  return t.startsWith('//') || t.startsWith('*') || t.startsWith('/*') || t === ''
}

function scanFile(filePath: string): number[] {
  const lines: number[] = []
  const content = readFileSync(filePath, 'utf-8')
  const fileLines = content.split('\n')
  fileLines.forEach((line, i) => {
    if (isCommentOnly(line)) return
    if (PATTERN.test(line)) lines.push(i + 1)
  })
  return lines
}

function walkDir(dir: string, ext: string): string[] {
  const out: string[] = []
  const entries = readdirSync(dir, { withFileTypes: true })
  for (const e of entries) {
    const full = join(dir, e.name)
    if (e.isDirectory()) {
      if (e.name !== 'node_modules' && e.name !== '.git') {
        out.push(...walkDir(full, ext))
      }
    } else if (e.isFile() && e.name.endsWith(ext)) {
      out.push(full)
    }
  }
  return out
}

function main() {
  // Production code only (app + lib). Tests may call routeExecutionPlan for contract tests.
  const tsFiles = [
    ...walkDir(join(ROOT, 'app'), '.ts'),
    ...walkDir(join(ROOT, 'lib'), '.ts'),
  ]
  const offenses: Offense[] = []
  for (const file of tsFiles) {
    const normalized = file.replace(/\\/g, '/')
    if (ALLOWLIST.has(normalized)) continue
    const lines = scanFile(file)
    if (lines.length > 0) {
      offenses.push({ file, lines })
    }
  }
  if (offenses.length > 0) {
    console.error('guard:execution — routeExecutionPlan( found outside allowlist (safe-execute.ts, router.ts):\n')
    for (const { file, lines } of offenses) {
      const relative = file.startsWith(ROOT) ? file.slice(ROOT.length).replace(/^[/\\]/, '') : file
      console.error(`  ${relative}:${lines.join(', ')}`)
    }
    process.exit(1)
  }
  console.log('guard:execution — OK (only safe-execute.ts and router.ts reference routeExecutionPlan)')
  process.exit(0)
}

main()
