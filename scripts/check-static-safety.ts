#!/usr/bin/env tsx
/**
 * Static safety check: routes/pages that touch DB or cookies must export dynamic = 'force-dynamic'.
 * Scans app (page.tsx and route.ts) for forbidden imports; fails if not marked dynamic.
 */

import { readFileSync, readdirSync, statSync } from 'fs'
import { join } from 'path'

const APP_DIR = join(process.cwd(), 'app')

const FORBIDDEN_PATTERNS = [
  /@\/lib\/supabase\/server/,
  /from\s+['"]next\/headers['"]/,
  /\bcookies\s*\(\s*\)/,
  /\bheaders\s*\(\s*\)/,
]

const SAFE_MARKERS = [
  /export\s+const\s+dynamic\s*=\s*['"]force-dynamic['"]/,
  /export\s+const\s+revalidate\s*=\s*0/,
]

function getRelevantFiles(): string[] {
  const pages: string[] = []
  const routes: string[] = []
  function walk(d: string) {
    try {
      for (const name of readdirSync(d)) {
        const full = join(d, name)
        const stat = statSync(full)
        if (stat.isDirectory()) walk(full)
        else if (name === 'page.tsx') pages.push(full)
        else if (name === 'route.ts') routes.push(full)
      }
    } catch (_) {}
  }
  walk(APP_DIR)
  return [...pages, ...routes]
}

function hasForbidden(content: string): boolean {
  return FORBIDDEN_PATTERNS.some((re) => re.test(content))
}

function hasSafeMarker(content: string): boolean {
  return SAFE_MARKERS.some((re) => re.test(content))
}

function main(): number {
  const files = getRelevantFiles()
  const violations: string[] = []
  for (const file of files) {
    try {
      const content = readFileSync(file, 'utf-8')
      if (!hasForbidden(content)) continue
      if (hasSafeMarker(content)) continue
      violations.push(file.replace(process.cwd() + '/', ''))
    } catch (e) {
      violations.push(file + ' (read error: ' + (e as Error).message + ')')
    }
  }
  if (violations.length > 0) {
    console.error('Static safety: the following files use DB/cookies/headers but do not export dynamic = "force-dynamic" (or revalidate = 0):')
    violations.forEach((v) => console.error('  -', v))
    return 1
  }
  console.log('Static safety: OK (all dynamic routes/pages are marked)')
  return 0
}

process.exit(main())
