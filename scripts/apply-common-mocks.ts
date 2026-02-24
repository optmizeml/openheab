#!/usr/bin/env tsx
/**
 * Batch apply common-mocks.ts to all test files
 * 
 * This script:
 * 1. Finds all test files with Supabase/OpenAI imports
 * 2. Checks if they already have mocks
 * 3. Adds common-mocks setup if missing
 */

import { readFileSync, writeFileSync, existsSync } from 'fs'
import { join } from 'path'
import { glob } from 'glob'

const TEST_DIR = join(process.cwd(), 'tests')
const COMMON_MOCKS_IMPORT = "import { setupCommonMocks } from '@/tests/helpers/common-mocks'"
const SETUP_MOCKS_CALL = 'setupCommonMocks()'

function hasSupabaseOrOpenAIImport(content: string): boolean {
  return /from ['"]@\/lib\/supabase|from ['"]@supabase|from ['"]@\/lib\/openai|import.*supabase|import.*openai/i.test(content)
}

function hasCommonMocks(content: string): boolean {
  return content.includes('setupCommonMocks') || content.includes('@/tests/helpers/common-mocks')
}

function hasExistingMocks(content: string): boolean {
  return /vi\.mock\(['"]@\/lib\/supabase|vi\.mock\(['"]@\/lib\/openai/i.test(content)
}

function addCommonMocks(content: string): string {
  // Find the first import statement
  const lines = content.split('\n')
  let firstImportIndex = -1
  
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].trim().startsWith('import ')) {
      firstImportIndex = i
      break
    }
  }
  
  if (firstImportIndex === -1) {
    // No imports found, add at the top
    return `${COMMON_MOCKS_IMPORT}\n${SETUP_MOCKS_CALL}\n\n${content}`
  }
  
  // Insert before first import
  const beforeImports = lines.slice(0, firstImportIndex)
  const importsAndAfter = lines.slice(firstImportIndex)
  
  // Check if there's already a vi import
  const hasViImport = beforeImports.some(line => line.includes("from 'vitest'") || line.includes('from "vitest"'))
  
  let mockSetup = ''
  if (!hasViImport) {
    mockSetup = `import { vi } from 'vitest'\n`
  }
  mockSetup += `${COMMON_MOCKS_IMPORT}\n\n${SETUP_MOCKS_CALL}\n`
  
  return [...beforeImports, mockSetup, ...importsAndAfter].join('\n')
}

async function main() {
  console.log('🔍 Finding test files with Supabase/OpenAI imports...\n')
  
  const testFiles = await glob('**/*.test.ts', { cwd: TEST_DIR, absolute: true })
  
  const filesToUpdate: string[] = []
  const filesSkipped: string[] = []
  const filesAlreadyHaveMocks: string[] = []
  
  for (const filePath of testFiles) {
    if (!existsSync(filePath)) continue
    
    const content = readFileSync(filePath, 'utf-8')
    
    if (!hasSupabaseOrOpenAIImport(content)) {
      continue // Skip files without Supabase/OpenAI imports
    }
    
    if (hasCommonMocks(content)) {
      filesAlreadyHaveMocks.push(filePath)
      continue
    }
    
    if (hasExistingMocks(content)) {
      filesSkipped.push(filePath)
      continue // Skip files that already have custom mocks
    }
    
    filesToUpdate.push(filePath)
  }
  
  console.log(`📊 Results:`)
  console.log(`  - Files to update: ${filesToUpdate.length}`)
  console.log(`  - Already have common mocks: ${filesAlreadyHaveMocks.length}`)
  console.log(`  - Skipped (have custom mocks): ${filesSkipped.length}\n`)
  
  if (filesToUpdate.length === 0) {
    console.log('✅ No files need updating!')
    return
  }
  
  console.log('📝 Files to update:')
  filesToUpdate.forEach(f => console.log(`  - ${f.replace(process.cwd(), '')}`))
  console.log()
  
  // Ask for confirmation (in a real script, you'd use readline)
  console.log('⚠️  This will modify test files. Review the list above.')
  console.log('   To apply changes, uncomment the writeFileSync line below.\n')
  
  // Apply changes
  for (const filePath of filesToUpdate) {
    const content = readFileSync(filePath, 'utf-8')
    const updated = addCommonMocks(content)
    
    // Uncomment to actually write:
    // writeFileSync(filePath, updated, 'utf-8')
    console.log(`✅ Would update: ${filePath.replace(process.cwd(), '')}`)
  }
  
  console.log('\n✅ Done! (No files were actually modified - uncomment writeFileSync to apply)')
}

main().catch(console.error)
