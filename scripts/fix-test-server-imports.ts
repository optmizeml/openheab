#!/usr/bin/env tsx
/**
 * Batch fix server-only import errors in test files
 * Adds mocks to test files that import @/lib/supabase/server
 */

import { readFileSync, writeFileSync } from 'fs'
import { glob } from 'glob'
import { join } from 'path'

const SUPABASE_MOCK = `// Mock server-only modules BEFORE any imports
vi.mock('@/lib/supabase/server', () => {
  const createThenableChain = () => {
    const chain: any = {
      from: vi.fn(() => chain),
      insert: vi.fn(() => chain),
      select: vi.fn(() => chain),
      update: vi.fn(() => chain),
      upsert: vi.fn(() => chain),
      delete: vi.fn(() => chain),
      eq: vi.fn(() => chain),
      neq: vi.fn(() => chain),
      gt: vi.fn(() => chain),
      gte: vi.fn(() => chain),
      lt: vi.fn(() => chain),
      lte: vi.fn(() => chain),
      like: vi.fn(() => chain),
      ilike: vi.fn(() => chain),
      is: vi.fn(() => chain),
      in: vi.fn(() => chain),
      contains: vi.fn(() => chain),
      or: vi.fn(() => chain),
      and: vi.fn(() => chain),
      order: vi.fn(() => chain),
      limit: vi.fn(() => chain),
      range: vi.fn(() => chain),
      single: vi.fn(() => Promise.resolve({ data: null, error: null })),
      maybeSingle: vi.fn(() => Promise.resolve({ data: null, error: null })),
      then: vi.fn((resolve) => Promise.resolve({ data: [], error: null }).then(resolve)),
      catch: vi.fn((reject) => Promise.resolve({ data: [], error: null }).catch(reject)),
    }
    return chain
  }
  
  const queryChain = createThenableChain()
  
  return {
    createClient: vi.fn(async () => ({
      from: vi.fn(() => queryChain),
      auth: {
        getUser: vi.fn(() => Promise.resolve({ data: { user: { id: 'test-user-id' } }, error: null })),
        getSession: vi.fn(() => Promise.resolve({ data: { session: null }, error: null })),
      },
    })),
  }
})

vi.mock('server-only', () => ({}))
`

async function main() {
  const testFiles = await glob('tests/**/*.test.ts', { cwd: process.cwd() })
  
  let fixed = 0
  let skipped = 0
  
  for (const file of testFiles) {
    const content = readFileSync(file, 'utf-8')
    
    // Skip if already has supabase mock
    if (content.includes('vi.mock(\'@/lib/supabase/server\'')) {
      skipped++
      continue
    }
    
    // Skip if doesn't import supabase/server
    if (!content.includes("from '@/lib/supabase/server'") && !content.includes('from "@/lib/supabase/server"')) {
      continue
    }
    
    // Find the first import statement
    const importMatch = content.match(/^(import\s+.*?from\s+['"]@\/lib\/supabase\/server['"];?\s*\n)/m)
    if (!importMatch) continue
    
    // Find where to insert (after vitest imports, before supabase import)
    const vitestImportMatch = content.match(/(import\s+.*?from\s+['"]vitest['"];?\s*\n)/)
    const insertAfter = vitestImportMatch ? vitestImportMatch.index! + vitestImportMatch[0].length : 0
    
    // Insert mock before supabase import
    const beforeImport = content.substring(0, importMatch.index!)
    const afterImport = content.substring(importMatch.index! + importMatch[0].length)
    
    // Ensure vi is imported
    let newContent = beforeImport
    if (!newContent.includes('import') || !newContent.includes('vi')) {
      // Add vi to vitest import if it exists, otherwise add new import
      const vitestImport = newContent.match(/(import\s+.*?from\s+['"]vitest['"];?\s*\n)/)
      if (vitestImport && !vitestImport[0].includes('vi')) {
        newContent = newContent.replace(
          vitestImport[0],
          vitestImport[0].replace('from \'vitest\'', '{ vi, ').replace('from "vitest"', '{ vi, ') + ' } from \'vitest\''
        )
      } else if (!vitestImport) {
        newContent = "import { vi } from 'vitest'\n" + newContent
      }
    }
    
    newContent += '\n' + SUPABASE_MOCK + '\n' + importMatch[0] + afterImport
    
    writeFileSync(file, newContent)
    fixed++
    console.log(`Fixed: ${file}`)
  }
  
  console.log(`\nFixed: ${fixed} files`)
  console.log(`Skipped (already have mocks): ${skipped} files`)
}

main().catch(console.error)
