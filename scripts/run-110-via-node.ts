#!/usr/bin/env tsx
/**
 * Run migration 110 (check_applied_migrations) via Node + pg.
 * No psql or Supabase CLI required.
 *
 * Requires DATABASE_URL in .env.local (Supabase → Project Settings → Database → Connection string URI).
 */

import { config } from 'dotenv'
import { readFileSync } from 'fs'
import { join } from 'path'
import pg from 'pg'

config({ path: join(process.cwd(), '.env.local') })
config({ path: join(process.cwd(), '.env') })

function getDatabaseUrl(): string | null {
  const url = process.env.DATABASE_URL
  if (url && url.startsWith('postgres')) return url
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const password = process.env.SUPABASE_DB_PASSWORD
  if (supabaseUrl && password) {
    const ref = supabaseUrl.match(/https:\/\/([^.]+)\.supabase\.co/)?.[1]
    if (ref) return `postgresql://postgres:${encodeURIComponent(password)}@db.${ref}.supabase.co:5432/postgres`
  }
  return null
}

const DATABASE_URL = getDatabaseUrl()

if (!DATABASE_URL) {
  console.error('❌ Set one of these in .env.local:')
  console.error('  • DATABASE_URL = full Postgres URI (Project Settings → Database → Connection string)')
  console.error('  • SUPABASE_DB_PASSWORD = database password (same place; URL is built from NEXT_PUBLIC_SUPABASE_URL)')
  process.exit(1)
}

async function main() {
  const client = new pg.Client({ connectionString: DATABASE_URL })
  const sqlPath = join(process.cwd(), 'scripts', 'run-110-migration.sql')
  const sql = readFileSync(sqlPath, 'utf-8')

  try {
    await client.connect()
    await client.query(sql)
    console.log('✅ Migration 110 applied: check_applied_migrations() updated.')
    console.log('Run: npm run verify:prod-env')
  } catch (e: unknown) {
    const err = e as { message?: string; code?: string }
    console.error('❌', err.message ?? err)
    process.exit(1)
  } finally {
    await client.end()
  }
}

main()
