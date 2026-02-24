#!/usr/bin/env tsx
/**
 * EEL — Backfill transaction_intents.organization_id (best-effort)
 * For rows where organization_id is null: try authoritative_states by subject_type+subject_fingerprint.
 * Usage: npx tsx scripts/backfill-transaction-intents-org.ts [--dry-run] [--batch=500]
 */

import { createClient } from '@supabase/supabase-js'

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SERVICE_KEY

const args = process.argv.slice(2)
const dryRun = args.includes('--dry-run')
const batchArg = args.find((a) => a.startsWith('--batch='))
const BATCH = batchArg ? parseInt(batchArg.split('=')[1], 10) : 500

async function main() {
  if (!SUPABASE_URL || !SUPABASE_KEY) {
    console.error('Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY')
    process.exit(1)
  }
  const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  })

  let updated = 0
  let skipped = 0
  let cursor: string | null = null

  if (dryRun) console.log('[dry-run] No writes will be performed.\n')

  while (true) {
    let query = supabase
      .from('transaction_intents')
      .select('id, subject_type, subject_fingerprint')
      .is('organization_id', null)
      .limit(BATCH)
      .order('id')

    if (cursor) {
      query = query.gt('id', cursor)
    }
    const { data: intents, error } = await query
    if (error) {
      console.error('Query error:', error)
      process.exit(1)
    }
    if (!intents?.length) break

    for (const row of intents) {
      const { data: state } = await supabase
        .from('authoritative_states')
        .select('organization_id')
        .eq('subject_type', row.subject_type)
        .eq('subject_fingerprint', row.subject_fingerprint)
        .order('verified_at', { ascending: false })
        .limit(1)
        .single()

      const orgId = (state as any)?.organization_id
      if (!orgId) {
        skipped++
        cursor = row.id
        continue
      }
      if (!dryRun) {
        const { error: up } = await supabase
          .from('transaction_intents')
          .update({ organization_id: orgId })
          .eq('id', row.id)
        if (up) {
          console.error('Update error for', row.id, up)
        } else {
          updated++
        }
      } else {
        updated++
      }
      cursor = row.id
    }
  }

  console.log('Backfill result:', { updated, skipped, dryRun })
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
