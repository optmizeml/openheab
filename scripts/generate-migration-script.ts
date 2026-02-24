#!/usr/bin/env tsx
/**
 * Generate consolidated migration SQL file
 * 
 * Combines all migration files into a single SQL file for easy execution
 * via Supabase Dashboard → SQL Editor
 */

import { readFileSync, readdirSync, writeFileSync } from 'fs'
import { join } from 'path'

const migrationsDir = join(process.cwd(), 'supabase', 'migrations')
const outputFile = join(process.cwd(), 'scripts', 'migrations-to-run.sql')

try {
  // Get all migration files sorted
  const files = readdirSync(migrationsDir)
    .filter(f => f.endsWith('.sql'))
    .sort()

  if (files.length === 0) {
    console.log('⚠️  No migration files found')
    process.exit(1)
  }

  console.log(`📋 Found ${files.length} migration files`)
  console.log(`📝 Generating consolidated SQL file...\n`)

  let combinedSQL = `-- ============================================
-- ExecuteOS Consolidated Migrations
-- Generated: ${new Date().toISOString()}
-- Total Migrations: ${files.length}
-- ============================================
-- 
-- INSTRUCTIONS:
-- 1. Go to: https://supabase.com/dashboard/project/qdzmseeidiynvotgzdmp
-- 2. Navigate to: SQL Editor
-- 3. Copy and paste this entire file
-- 4. Click "Run" to execute all migrations
-- 
-- NOTE: If you encounter errors, you may need to run
-- migrations individually. Each migration is separated
-- by a comment block.
-- ============================================

`

  files.forEach((file, index) => {
    const filePath = join(migrationsDir, file)
    const sql = readFileSync(filePath, 'utf-8')
    
    combinedSQL += `-- ============================================
-- Migration ${index + 1}/${files.length}: ${file}
-- ============================================

${sql}

`
  })

  // Write consolidated file
  writeFileSync(outputFile, combinedSQL)

  console.log(`✅ Generated: ${outputFile}`)
  console.log(`   Total migrations: ${files.length}`)
  console.log(`   File size: ${(combinedSQL.length / 1024).toFixed(2)} KB`)
  console.log(`\n📋 Next Steps:`)
  console.log(`   1. Go to: https://supabase.com/dashboard/project/qdzmseeidiynvotgzdmp`)
  console.log(`   2. Navigate to: SQL Editor`)
  console.log(`   3. Open: ${outputFile}`)
  console.log(`   4. Copy and paste into SQL Editor`)
  console.log(`   5. Click "Run"`)
  console.log(``)
} catch (error: any) {
  console.error('❌ Error generating migration script:', error.message)
  process.exit(1)
}
