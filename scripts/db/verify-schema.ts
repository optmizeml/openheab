#!/usr/bin/env tsx
/**
 * Run scripts/db/verify-schema.sql against the database and print PASS/FAIL.
 * Requires DATABASE_URL (Postgres connection string) or SUPABASE_DB_URL.
 * Example: DATABASE_URL=postgresql://postgres.[ref]:[password]@aws-0-[region].pooler.supabase.com:6543/postgres npm run db:verify
 */

import { config } from 'dotenv'
import { join } from 'path'
import { readFileSync } from 'fs'
import { Client } from 'pg'

config({ path: join(process.cwd(), '.env.local') })
config({ path: join(process.cwd(), '.env') })

const DATABASE_URL = process.env.DATABASE_URL || process.env.SUPABASE_DB_URL

async function main() {
  if (!DATABASE_URL) {
    console.error('FAIL: DATABASE_URL or SUPABASE_DB_URL not set')
    console.error('Set one of these to a Postgres connection string (e.g. from Supabase Project Settings > Database)')
    process.exit(1)
  }

  const sqlPath = join(process.cwd(), 'scripts', 'db', 'verify-schema.sql')
  const sql = readFileSync(sqlPath, 'utf-8')

  const client = new Client({ connectionString: DATABASE_URL })
  try {
    await client.connect()
    const res = await client.query(sql)
    const missing = (res.rows as { missing: string }[]).map((r) => r.missing)
    if (missing.length === 0) {
      console.log('PASS: All required tables and columns exist in public schema.')
      process.exit(0)
    }
    console.error('FAIL: Missing required schema elements:')
    missing.forEach((m) => console.error('  -', m))
    console.error('Apply scripts/db/migrations-v13.sql in Supabase SQL Editor if needed.')
    process.exit(1)
  } catch (e) {
    console.error('FAIL:', e instanceof Error ? e.message : e)
    process.exit(1)
  } finally {
    await client.end().catch(() => {})
  }
}

main()
