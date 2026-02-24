#!/usr/bin/env tsx
/**
 * Chaos test: leader lease CAS.
 * Asserts: (a) only one instance acquires initially, (b) renewal by non-leader fails,
 * (c) after lease_until passes, second instance acquires.
 * Loads .env.local / .env from project root (script-only; no app runtime).
 */

import { resolve } from 'path'
import { existsSync } from 'fs'
import { config } from 'dotenv'
import { createClient } from '@supabase/supabase-js'

// Load env from project root (script-only)
const root = resolve(process.cwd())
const envLocal = resolve(root, '.env.local')
const env = resolve(root, '.env')
if (existsSync(env)) config({ path: env })
if (existsSync(envLocal)) config({ path: envLocal })

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY

const INSTANCE_A = 'chaos-instance-a'
const INSTANCE_B = 'chaos-instance-b'
const LEASE_SEC_SHORT = 2

function fail(message: string): never {
  console.error(message)
  process.exit(1)
}

function checkEnv(): void {
  const missing: string[] = []
  if (!SUPABASE_URL) missing.push('URL (NEXT_PUBLIC_SUPABASE_URL or SUPABASE_URL)')
  if (!SUPABASE_KEY) missing.push('key (SUPABASE_SERVICE_ROLE_KEY or SUPABASE_SERVICE_KEY)')
  if (missing.length === 0) return
  console.error('Missing required env:', missing.join(', '))
  console.error('Looked in:', envLocal, existsSync(envLocal) ? '(found)' : '(not found)')
  console.error('         ', env, existsSync(env) ? '(found)' : '(not found)')
  process.exit(1)
}

async function main(): Promise<void> {
  checkEnv()

  const supabase = createClient(SUPABASE_URL!, SUPABASE_KEY!, {
    auth: { autoRefreshToken: false, persistSession: false },
  })

  const { data: goals } = await supabase.from('goals').select('id').limit(1)
  let goalId = goals?.[0]?.id
  let createdGoalId: string | null = null
  if (!goalId) {
    const { data: ins } = await supabase.from('goals').insert({
      user_id: '00000000-0000-0000-0000-000000000000',
      type: 'CUSTOM_EXECUTION',
      status: 'running',
      input_json: {},
      intent_text: 'chaos-lease-test',
    }).select('id').single()
    goalId = ins?.id ?? null
    createdGoalId = goalId
    if (!goalId) fail('Could not create test goal')
  }

  const { data: runRow, error: runErr } = await supabase
    .from('execution_runs')
    .insert({
      goal_id: goalId,
      status: 'running',
      metadata: {},
    })
    .select('id')
    .single()

  if (runErr || !runRow?.id) {
    fail(`Could not create test run: ${runErr?.message ?? 'unknown'}`)
  }
  const runId = runRow.id

  try {
    const { data: a1 } = await supabase.rpc('try_acquire_run_leader_lease', {
      p_run_id: runId,
      p_instance_id: INSTANCE_A,
      p_lease_seconds: LEASE_SEC_SHORT,
    })
    if (a1 !== true) fail('FAIL: Instance A should acquire initially')
    console.log('OK: Instance A acquired initially')

    const { data: b1 } = await supabase.rpc('try_acquire_run_leader_lease', {
      p_run_id: runId,
      p_instance_id: INSTANCE_B,
      p_lease_seconds: LEASE_SEC_SHORT,
    })
    if (b1 === true) fail('FAIL: Instance B (non-leader) should not acquire while A holds lease')
    console.log('OK: Instance B denied while A holds lease')

    await new Promise((r) => setTimeout(r, (LEASE_SEC_SHORT + 1) * 1000))
    const { data: b2 } = await supabase.rpc('try_acquire_run_leader_lease', {
      p_run_id: runId,
      p_instance_id: INSTANCE_B,
      p_lease_seconds: LEASE_SEC_SHORT,
    })
    if (b2 !== true) fail('FAIL: Instance B should acquire after lease expiry')
    console.log('OK: Instance B acquired after lease expiry')

    console.log('\nChaos lease CAS: all assertions passed.')
  } finally {
    await supabase.from('execution_runs').delete().eq('id', runId)
    if (createdGoalId) await supabase.from('goals').delete().eq('id', createdGoalId)
  }
}

main().catch((err) => {
  console.error(err?.message ?? 'Chaos lease script failed')
  process.exit(1)
})
