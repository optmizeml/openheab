/**
 * Multi-instance leader leasing (Postgres/Supabase).
 * Only the instance that holds the lease may: emit heartbeat, escalate, run watchdog recovery, set terminal due to timeout/stall.
 */

import { createClient } from '@/lib/supabase/server'
import { logRunObservability } from './observability-run'

const LEASE_DURATION_SEC = 45
const RENEW_INTERVAL_SEC = 15
const IS_LEADER_CACHE_TTL_MS = 2500

export const INSTANCE_ID: string =
  typeof process !== 'undefined' && process.env?.INSTANCE_ID
    ? process.env.INSTANCE_ID
    : typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `instance_${Date.now()}_${Math.random().toString(36).slice(2)}`

const isLeaderCache = new Map<string, { until: number; value: boolean }>()

/** Clear per-run leader cache (e.g. on demotion). Call from cleanupLocalExecution. */
export function clearLeaderCache(runId: string): void {
  isLeaderCache.delete(runId)
}

/**
 * CAS: acquire lease if none or expired; renew if we already hold it.
 * Returns true iff this instance is now the leader for the run.
 * When goalId is provided, emits LEASE_ACQUIRED / LEASE_RENEWED / LEASE_DENIED.
 */
export async function tryAcquireOrRenewLease(
  runId: string,
  supabase?: Awaited<ReturnType<typeof createClient>>,
  options?: { goalId?: string }
): Promise<boolean> {
  const hadCache =
    (() => {
      const c = isLeaderCache.get(runId)
      return c != null && Date.now() < c.until && c.value
    })()
  const client = supabase ?? await createClient()
  const { data, error } = await client.rpc('try_acquire_run_leader_lease', {
    p_run_id: runId,
    p_instance_id: INSTANCE_ID,
    p_lease_seconds: LEASE_DURATION_SEC,
  })
  if (error) {
    if (options?.goalId) {
      logRunObservability('LEASE_DENIED', {
        goalId: options.goalId,
        runId,
        timestamp: new Date().toISOString(),
        reason: 'rpc_error',
      })
    }
    return false
  }
  const ok = data === true
  if (ok) {
    isLeaderCache.set(runId, { until: Date.now() + IS_LEADER_CACHE_TTL_MS, value: true })
  }
  if (options?.goalId) {
    if (ok) {
      logRunObservability(hadCache ? 'LEASE_RENEWED' : 'LEASE_ACQUIRED', {
        goalId: options.goalId,
        runId,
        timestamp: new Date().toISOString(),
      })
    } else {
      logRunObservability('LEASE_DENIED', {
        goalId: options.goalId,
        runId,
        timestamp: new Date().toISOString(),
        reason: 'cas_failed',
      })
    }
  }
  return ok
}

/**
 * True if this instance is the leader (we hold the lease and it is not expired).
 * Cache allowed for 2–3 seconds.
 */
export async function isLeader(
  runId: string,
  supabase?: Awaited<ReturnType<typeof createClient>>
): Promise<boolean> {
  const cached = isLeaderCache.get(runId)
  if (cached && Date.now() < cached.until) {
    return cached.value
  }
  const client = supabase ?? await createClient()
  const { data: row } = await client
    .from('execution_runs')
    .select('metadata')
    .eq('id', runId)
    .single()
  const meta = (row as { metadata?: Record<string, unknown> } | null)?.metadata ?? {}
  const leaderId = meta.leader_instance_id as string | undefined
  const leaseUntil = meta.leader_lease_until as string | undefined
  const ok =
    leaderId === INSTANCE_ID &&
    leaseUntil != null &&
    leaseUntil !== '' &&
    !isNaN(new Date(leaseUntil).getTime()) &&
    new Date(leaseUntil).getTime() > Date.now()
  isLeaderCache.set(runId, { until: Date.now() + IS_LEADER_CACHE_TTL_MS, value: ok })
  return ok
}

/**
 * Clear leader lease when run becomes terminal so a resumed run can get a fresh leader.
 */
export async function clearLeaderLease(
  runId: string,
  supabase?: Awaited<ReturnType<typeof createClient>>
): Promise<void> {
  const client = supabase ?? await createClient()
  await client.rpc('clear_run_leader_lease', { p_run_id: runId })
  isLeaderCache.delete(runId)
}

export function getLeaderRenewIntervalMs(): number {
  return RENEW_INTERVAL_SEC * 1000
}
