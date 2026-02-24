#!/usr/bin/env npx tsx
/**
 * Export the whole codebase to a single file for pasting/uploading to Claude.
 * Excludes node_modules, .next, .git, .env, and other heavy or secret paths.
 *
 * Usage: npx tsx scripts/export-for-claude.ts [output-file]
 * Default output: export-for-claude.txt in project root
 */

import { readdirSync, readFileSync, statSync, writeFileSync } from 'fs'
import { join, relative } from 'path'

const ROOT = process.cwd()
const SKIP_DIRS = new Set([
  'node_modules',
  '.next',
  'out',
  'dist',
  'build',
  '.git',
  '.vercel',
  'coverage',
  'playwright-report',
  'test-results',
  '.turbo',
  'GitHub',
  'Revenue-operator',
])
const SKIP_PREFIXES = ['.env', 'npm-debug', 'yarn-debug', 'pnpm-debug']
const SKIP_FILES = new Set(['.DS_Store', 'package-lock.json']) // lock file is huge
const MAX_FILE_BYTES = 500_000 // skip binary or huge files (e.g. 500KB)

function shouldSkipDir(name: string): boolean {
  return SKIP_DIRS.has(name) || name.startsWith('.')
}

function shouldSkipFile(name: string): boolean {
  if (SKIP_FILES.has(name)) return true
  return SKIP_PREFIXES.some((p) => name.startsWith(p))
}

function* walk(dir: string): Generator<string> {
  const entries = readdirSync(dir, { withFileTypes: true })
  for (const e of entries) {
    const full = join(dir, e.name)
    const rel = relative(ROOT, full)
    if (e.isDirectory()) {
      if (!shouldSkipDir(e.name)) yield* walk(full)
    } else if (e.isFile()) {
      if (!shouldSkipFile(e.name)) yield rel
    }
  }
}

function main() {
  const outPath = process.argv[2] || join(ROOT, 'export-for-claude.txt')
  const lines: string[] = []
  const sep = '\n---\n\n'

  for (const rel of walk(ROOT)) {
    const full = join(ROOT, rel)
    try {
      const stat = statSync(full)
      if (stat.size > MAX_FILE_BYTES) {
        lines.push(`# FILE: ${rel} (skipped: ${(stat.size / 1024).toFixed(0)}KB)`)
        lines.push('')
        continue
      }
      const buf = readFileSync(full)
      if (!buf.length) {
        lines.push(`# FILE: ${rel} (empty)`)
        lines.push('')
        continue
      }
      const text = buf.toString('utf-8')
      if (!/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(text)) {
        lines.push(`# FILE: ${rel}`)
        lines.push('')
        lines.push(text)
        lines.push('')
      } else {
        lines.push(`# FILE: ${rel} (binary, skipped)`)
        lines.push('')
      }
    } catch (err) {
      lines.push(`# FILE: ${rel} (read error: ${(err as Error).message})`)
      lines.push('')
    }
    lines.push(sep)
  }

  const content = lines.join('\n')
  writeFileSync(outPath, content, 'utf-8')
  console.log(`Wrote ${(content.length / 1024 / 1024).toFixed(2)} MB to ${outPath}`)
  console.log('You can open this file and paste sections into Claude, or upload the file.')
}

main()
