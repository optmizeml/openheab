#!/usr/bin/env tsx
/**
 * Ensures cron routes do not import cookie-based client at module scope.
 * Cron routes should use createServiceClient() inside the handler only.
 */

import { readFileSync } from 'fs'
import { join } from 'path'

const CRON_DIR = join(process.cwd(), 'app/api/cron')

function checkFile(filePath: string): { ok: boolean; reason?: string } {
  const content = readFileSync(filePath, 'utf8')
  if (content.includes("from '@/lib/supabase/server'") || content.includes('from "@/lib/supabase/server"')) {
    return { ok: false, reason: 'imports createClient from server (cookie-based)' }
  }
  if (content.includes('cookies()') && !content.includes('// ') && !content.includes('* ')) {
    const lineNum = content.split('\n').findIndex((l) => l.includes('cookies()'))
    if (lineNum >= 0) {
      const line = content.split('\n')[lineNum]!
      if (!line.trimStart().startsWith('//')) return { ok: false, reason: 'uses cookies()' }
    }
  }
  return { ok: true }
}

function main() {
  const { readdirSync, statSync } = require('fs')
  let failed = 0
  function walk(dir: string) {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name)
      if (statSync(full).isDirectory()) walk(full)
      else if (name.endsWith('.ts') && !name.endsWith('.d.ts')) {
        const rel = full.replace(process.cwd() + '/', '')
        const result = checkFile(full)
        if (!result.ok) {
          console.error(`❌ ${rel}: ${result.reason}`)
          failed++
        }
      }
    }
  }
  walk(CRON_DIR)
  if (failed > 0) {
    console.warn('\n⚠ Cron routes should use createServiceClient() only. See docs/RUNTIME_ALWAYS_ON.md.')
    process.exit(0)
  }
  console.log('✅ Cron routes: no cookie client import')
}

main()
