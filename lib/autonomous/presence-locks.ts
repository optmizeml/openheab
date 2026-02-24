/**
 * ZERO-TOUCH HARDENING — B6: Presence-level mutex
 * Prevent 2 monitors from refreshing the same session simultaneously.
 */

import { createClient } from '@/lib/supabase/server'

const LOCK_TTL_MS = 10 * 60 * 1000 // 10 min

/**
 * Acquire lock for presence. Returns true if acquired.
 */
export async function acquirePresenceLock(
  presenceId: string,
  runId: string
): Promise<boolean> {
  const supabase = await createClient()
  const now = new Date()
  const expiresAt = new Date(now.getTime() + LOCK_TTL_MS)

  const { data: existing } = await supabase
    .from('presence_locks')
    .select('id, expires_at')
    .eq('presence_id', presenceId)
    .single()

  if (existing) {
    const exp = new Date((existing as any).expires_at)
    if (exp > now) return false
    await supabase.from('presence_locks').delete().eq('presence_id', presenceId)
  }

  const { error } = await supabase.from('presence_locks').insert({
    presence_id: presenceId,
    locked_by_run_id: runId,
    locked_at: now.toISOString(),
    expires_at: expiresAt.toISOString(),
  })

  return !error
}

/**
 * Release lock on finalize.
 */
export async function releasePresenceLock(presenceId: string, runId: string): Promise<void> {
  const supabase = await createClient()
  await supabase
    .from('presence_locks')
    .delete()
    .eq('presence_id', presenceId)
    .eq('locked_by_run_id', runId)
}

/**
 * Check if presence is locked by another run. If so, caller should re-enqueue with delay.
 */
export async function isPresenceLockedByOther(
  presenceId: string,
  currentRunId: string
): Promise<boolean> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('presence_locks')
    .select('locked_by_run_id, expires_at')
    .eq('presence_id', presenceId)
    .single()

  if (!data) return false
  if (new Date((data as any).expires_at) <= new Date()) return false
  return (data as any).locked_by_run_id !== currentRunId
}

/**
 * Extend lock TTL (call periodically during long run).
 */
export async function extendPresenceLock(presenceId: string, runId: string): Promise<void> {
  const supabase = await createClient()
  const expiresAt = new Date(Date.now() + LOCK_TTL_MS)
  await supabase
    .from('presence_locks')
    .update({ expires_at: expiresAt.toISOString() })
    .eq('presence_id', presenceId)
    .eq('locked_by_run_id', runId)
}
