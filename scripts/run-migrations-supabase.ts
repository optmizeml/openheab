#!/usr/bin/env tsx
/**
 * Run Supabase Migrations
 * 
 * This script can run migrations via:
 * 1. Supabase CLI (if linked)
 * 2. Supabase Management API (if available)
 * 3. Direct SQL execution (fallback)
 * 4. Manual instructions (if all else fails)
 */

import { config } from 'dotenv'
import { join } from 'path'
config({ path: join(process.cwd(), '.env.local') })
config({ path: join(process.cwd(), '.env') })

import { createClient } from '@supabase/supabase-js'
import { readFileSync, readdirSync } from 'fs'
import { execSync } from 'child_process'

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('❌ Missing Supabase credentials')
  console.error('Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY')
  process.exit(1)
}

// Extract project ref
const PROJECT_REF = SUPABASE_URL.match(/https:\/\/([^.]+)\.supabase\.co/)?.[1]

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
})

async function runMigrations() {
  console.log('🗄️  ExecuteOS Migration Runner')
  console.log('==============================\n')

  const migrationsDir = join(process.cwd(), 'supabase', 'migrations')

  if (!migrationsDir || !require('fs').existsSync(migrationsDir)) {
    console.error('❌ Migrations directory not found:', migrationsDir)
    process.exit(1)
  }

  // Get all migration files sorted
  const files = readdirSync(migrationsDir)
    .filter(f => f.endsWith('.sql'))
    .sort()

  if (files.length === 0) {
    console.log('⚠️  No migration files found')
    return
  }

  console.log(`Found ${files.length} migration files\n`)

  // Method 1: Try Supabase CLI
  console.log('🔍 Method 1: Trying Supabase CLI...')
  try {
    // Check if project is linked
    const linkCheck = execSync('supabase projects list 2>&1', { encoding: 'utf-8' })
    
    if (PROJECT_REF) {
      console.log(`   Linking to project: ${PROJECT_REF}`)
      try {
        execSync(`supabase link --project-ref ${PROJECT_REF}`, { stdio: 'inherit' })
        console.log('   ✅ Linked successfully')
        
        console.log('   📤 Pushing migrations...')
        execSync('supabase db push', { stdio: 'inherit' })
        console.log('   ✅ Migrations pushed via CLI')
        return
      } catch (error: any) {
        console.log('   ⚠️  CLI method failed, trying alternative...')
      }
    }
  } catch (error) {
    console.log('   ⚠️  Supabase CLI not available or not linked')
  }

  // Method 2: Try direct SQL via pg (DATABASE_URL or SUPABASE_DB_PASSWORD)
  const scriptPath = join(process.cwd(), 'scripts', 'run-all-migrations-via-pg.ts')
  if (require('fs').existsSync(scriptPath)) {
    const url = process.env.DATABASE_URL
    const pw = process.env.SUPABASE_DB_PASSWORD
    const hasDb = (url && url.startsWith('postgres')) || (process.env.NEXT_PUBLIC_SUPABASE_URL && pw)
    if (hasDb) {
      console.log('\n🔍 Method 2: Running migrations via direct Postgres (DATABASE_URL)...')
      try {
        const { execSync } = require('child_process')
        execSync(`npx tsx "${scriptPath}"`, { stdio: 'inherit' })
        console.log('   ✅ Migrations applied via pg')
        return
      } catch (e) {
        console.log('   ⚠️  Direct SQL failed, continuing to manual options')
      }
    }
  }

  // Method 3: Check database connectivity
  console.log('\n🔍 Method 3: Checking database connectivity...')
  const { error } = await supabase.from('goals').select('id').limit(1)
  if (error && error.code === 'PGRST116') {
    console.log('   ⚠️  Database not accessible or migrations needed')
  } else if (!error) {
    console.log('   ✅ Database connection successful')
  }

  // Method 4: Generate migration script for manual execution
  console.log('\n📋 Method 4: Generating migration script for manual execution...')
  
  const migrationScript = files.map(file => {
    const filePath = join(migrationsDir, file)
    const sql = readFileSync(filePath, 'utf-8')
    return `-- Migration: ${file}\n${sql}\n`
  }).join('\n\n-- ============================================\n\n')

  const scriptPath = join(process.cwd(), 'scripts', 'migrations-to-run.sql')
  require('fs').writeFileSync(scriptPath, migrationScript)
  
  console.log(`   ✅ Migration script generated: ${scriptPath}`)
  console.log(`   📄 Contains ${files.length} migrations`)

  // Method 5: Provide manual instructions
  console.log('\n📋 Method 5: Manual Execution Instructions')
  console.log('==========================================\n')
  
  console.log('To run migrations manually:')
  console.log('')
  console.log('Option A: Via Supabase Dashboard (Recommended)')
  console.log(`  1. Go to: https://supabase.com/dashboard/project/${PROJECT_REF}`)
  console.log('  2. Navigate to: SQL Editor')
  console.log('  3. Copy and paste migrations from: scripts/migrations-to-run.sql')
  console.log('  4. Run each migration in order')
  console.log('')
  console.log('Option B: Via Supabase CLI')
  console.log(`  supabase link --project-ref ${PROJECT_REF}`)
  console.log('  supabase db push')
  console.log('')
  console.log('Option C: Via psql (if you have direct database access)')
  console.log(`  psql "${SUPABASE_URL.replace('https://', 'postgresql://postgres:[PASSWORD]@db.')}" -f scripts/migrations-to-run.sql`)
  console.log('')

  // List migration files
  console.log('Migration files to run:')
  files.forEach((file, index) => {
    console.log(`  ${index + 1}. ${file}`)
  })
  console.log('')
}

runMigrations().catch(console.error)
