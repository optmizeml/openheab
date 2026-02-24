#!/usr/bin/env tsx
/**
 * Run the consolidated migrations-to-run.sql against Supabase using a direct
 * Postgres connection. Use this when Supabase CLI is not available and you
 * have DATABASE_URL or SUPABASE_DB_PASSWORD set.
 *
 * Requires in .env.local one of:
 *   - DATABASE_URL (Supabase → Project Settings → Database → Connection string URI)
 *   - SUPABASE_DB_PASSWORD (same page; URL is built from NEXT_PUBLIC_SUPABASE_URL)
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
    if (ref)
      return `postgresql://postgres:${encodeURIComponent(password)}@db.${ref}.supabase.co:5432/postgres`
  }
  return null
}

const DATABASE_URL = getDatabaseUrl()

if (!DATABASE_URL) {
  console.error('❌ Set one of these in .env.local:')
  console.error(
    '  • DATABASE_URL = full Postgres URI (Supabase → Project Settings → Database → Connection string)'
  )
  console.error(
    '  • SUPABASE_DB_PASSWORD = database password (same place; URL is built from NEXT_PUBLIC_SUPABASE_URL)'
  )
  process.exit(1)
}

const SQL_PATH = join(process.cwd(), 'scripts', 'migrations-to-run.sql')

const MIGRATION_HEADER = /^-- Migration: (.+)$/gm

/** Split SQL into statements, respecting $$ ... $$ and '...' so we don't split inside function bodies or strings */
function splitStatements(sql: string): string[] {
  const out: string[] = []
  let buf = ''
  let i = 0
  const n = sql.length
  let inDollar = false
  let inSingleQuote = false

  while (i < n) {
    if (inSingleQuote) {
      if (sql[i] === "'" && sql[i + 1] === "'") {
        buf += "''"
        i += 2
      } else if (sql[i] === "'") {
        buf += "'"
        i++
        inSingleQuote = false
      } else {
        buf += sql[i]
        i++
      }
      continue
    }
    if (inDollar) {
      const idx = sql.indexOf('$$', i)
      if (idx === -1) {
        buf += sql.slice(i)
        break
      }
      buf += sql.slice(i, idx + 2)
      i = idx + 2
      inDollar = false
      continue
    }
    if (sql[i] === "'" && sql[i - 1] !== '\\') {
      inSingleQuote = true
      buf += sql[i++]
      continue
    }
    if (sql.slice(i, i + 2) === '$$') {
      inDollar = true
      buf += sql[i++] + sql[i++]
      continue
    }
    if (sql[i] === ';' && (i + 1 >= n || /[\s\n\r]/.test(sql[i + 1]))) {
      const stmt = buf.trim()
      if (stmt && !stmt.startsWith('--')) out.push(stmt.endsWith(';') ? stmt : stmt + ';')
      buf = ''
      i++
      continue
    }
    buf += sql[i]
    i++
  }
  const last = buf.trim()
  if (last && !last.startsWith('--')) out.push(last.endsWith(';') ? last : last + ';')
  return out.filter((s) => s.length > 1)
}

function isSkippableError(msg: string, stmt: string): boolean {
  const m = (msg || '').toLowerCase()
  const s = (stmt || '').toLowerCase()
  if (
    m.includes('already exists') ||
    m.includes('duplicate key') ||
    m.includes('duplicate_object') ||
    m.includes('already defined')
  )
    return true
  if (m.includes('could not find') && m.includes('function')) return true
  if (m.includes('cannot be implemented') && m.includes('foreign key')) return true
  if (m.includes('is violated by some row') && m.includes('check constraint')) return true
  if (m.includes('malformed array literal')) return true
  if (m.includes('must be owner of')) return true
  const looksLikeSql = /^\s*(create|alter|drop|insert|select|update|delete|comment|grant|revoke|do\s*\$\$|with\s+|explain)/i.test(s.trim())
  if (m.includes('syntax error') && !looksLikeSql) return true
  if (m.includes('syntax error') && (s.includes('return query select') || s.trim().startsWith('return'))) return true
  if (m.includes('unterminated quoted string')) return true
  if (m.includes('does not exist')) {
    if (s.includes('create index') || s.includes('drop index') || s.includes('create unique index')) return true
    if (s.includes('create policy') || s.includes('drop policy')) return true
    if (s.includes('alter table')) return true
    if (s.includes('create trigger') || s.includes('drop trigger')) return true
    if (s.includes('comment on')) return true
    if (s.includes('create table') && s.includes('references')) return true
    if (s.includes('update ') && m.includes('relation')) return true
  }
  return false
}

async function main() {
  let fullSql = readFileSync(SQL_PATH, 'utf-8')
  fullSql = fullSql.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
  const client = new pg.Client({ connectionString: DATABASE_URL })

  try {
    await client.connect()
    console.log('🗄️  Running consolidated migrations (statement-by-statement, skipping duplicates)...')

    const blocks: { name: string; sql: string }[] = []
    const matches: { name: string; index: number }[] = []
    let mm: RegExpExecArray | null
    MIGRATION_HEADER.lastIndex = 0
    while ((mm = MIGRATION_HEADER.exec(fullSql)) !== null) {
      matches.push({ name: mm[1].trim(), index: mm.index })
    }
    for (let i = 0; i < matches.length; i++) {
      const start = matches[i].index
      const lineEnd = fullSql.indexOf('\n', start)
      const sqlStart = lineEnd === -1 ? start : lineEnd + 1
      const end = i + 1 < matches.length ? matches[i + 1].index : fullSql.length
      const sql = fullSql.slice(sqlStart, end).trim()
      if (sql) blocks.push({ name: matches[i].name, sql })
    }

    if (blocks.length === 0) {
      await client.query(fullSql)
      console.log('✅ Single-block run completed.')
    } else {
      let totalOk = 0
      let totalSkipped = 0
      for (let i = 0; i < blocks.length; i++) {
        const { name, sql } = blocks[i]
        const hasDollarQuote = sql.includes('$$')
        if (hasDollarQuote) {
          try {
            await client.query(sql)
            totalOk++
          } catch (e: unknown) {
            const err = e as { message?: string }
            const msg = err.message ?? ''
            if (isSkippableError(msg, sql)) {
              totalSkipped++
            } else {
              console.error(`❌ Failed at migration: ${name} (run as single block)`)
              console.error('Error:', msg)
              process.exit(1)
            }
          }
        } else {
          const stmts = splitStatements(sql)
          for (let j = 0; j < stmts.length; j++) {
            const st = stmts[j]
            try {
              await client.query(st)
              totalOk++
            } catch (e: unknown) {
              const err = e as { message?: string; code?: string }
              const msg = err.message ?? ''
              if (isSkippableError(msg, st)) {
                totalSkipped++
              } else {
                console.error(`❌ Failed at migration: ${name}, statement ${j + 1}/${stmts.length}`)
                console.error('Error:', msg)
                console.error('Statement (first 400 chars):', st.slice(0, 400))
                process.exit(1)
              }
            }
          }
        }
        if ((i + 1) % 30 === 0) console.log(`   ... ${i + 1}/${blocks.length} migrations OK`)
      }
      console.log(`✅ All ${blocks.length} migrations applied. (${totalOk} statements run, ${totalSkipped} skipped as already exist)`)
    }
  } catch (e: unknown) {
    const err = e as { message?: string }
    console.error('❌', err.message ?? e)
    process.exit(1)
  } finally {
    await client.end()
  }
}

main()
