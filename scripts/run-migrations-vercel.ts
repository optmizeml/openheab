#!/usr/bin/env tsx
/**
 * Run Supabase migrations via Vercel/Supabase connection
 * 
 * This script can be run from Vercel or locally to apply migrations
 */

import { createClient } from '@supabase/supabase-js'
import { readFileSync, readdirSync } from 'fs'
import { join } from 'path'

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('❌ Missing Supabase credentials')
  console.error('Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY')
  process.exit(1)
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
})

async function runMigrations() {
  console.log('🗄️  Running Supabase Migrations')
  console.log('==================================\n')

  const migrationsDir = join(process.cwd(), 'supabase', 'migrations')

  try {
    // Get list of migration files
    const files = readdirSync(migrationsDir)
      .filter(f => f.endsWith('.sql'))
      .sort()

    if (files.length === 0) {
      console.log('⚠️  No migration files found')
      return
    }

    console.log(`Found ${files.length} migration files\n`)

    // Check which migrations have already been applied
    const { data: appliedMigrations } = await supabase
      .from('supabase_migrations')
      .select('name')
      .order('version', { ascending: true })

    const appliedNames = new Set(
      appliedMigrations?.map((m: any) => m.name) || []
    )

    let appliedCount = 0
    let skippedCount = 0

    for (const file of files) {
      const filePath = join(migrationsDir, file)
      const sql = readFileSync(filePath, 'utf-8')

      // Skip if already applied
      if (appliedNames.has(file)) {
        console.log(`⏭️  Skipping ${file} (already applied)`)
        skippedCount++
        continue
      }

      console.log(`📤 Running ${file}...`)

      try {
        // Execute migration via Supabase REST API
        // Note: This requires the migration to be run via Supabase Dashboard SQL Editor
        // or via Supabase CLI for full support
        
        // Alternative: Use Supabase Management API if available
        const { error } = await supabase.rpc('exec_sql', { query: sql })

        if (error) {
          // If RPC doesn't exist, try direct query execution
          // This is a fallback - migrations should ideally be run via Supabase CLI
          console.log(`   ⚠️  Direct execution not available`)
          console.log(`   💡 Run this migration manually via Supabase Dashboard → SQL Editor`)
          console.log(`   📄 File: ${filePath}\n`)
          continue
        }

        console.log(`   ✅ Migration applied`)
        appliedCount++
      } catch (error: any) {
        console.log(`   ⚠️  Error: ${error.message}`)
        console.log(`   💡 Run this migration manually via Supabase Dashboard → SQL Editor`)
        console.log(`   📄 File: ${filePath}\n`)
      }
    }

    console.log('\n✅ Migration Summary:')
    console.log(`   Applied: ${appliedCount}`)
    console.log(`   Skipped: ${skippedCount}`)
    console.log(`   Total: ${files.length}`)

    if (appliedCount < files.length - skippedCount) {
      console.log('\n⚠️  Some migrations need manual execution')
      console.log('   Go to: Supabase Dashboard → SQL Editor')
      console.log('   Copy and paste migration files from supabase/migrations/')
    }
  } catch (error: any) {
    console.error('❌ Error reading migrations:', error.message)
    console.error('\n💡 Alternative: Run migrations via Supabase Dashboard')
    console.error('   1. Go to: https://supabase.com/dashboard')
    console.error('   2. Navigate to: SQL Editor')
    console.error('   3. Copy and paste each migration file from supabase/migrations/')
    process.exit(1)
  }
}

runMigrations().catch(console.error)
