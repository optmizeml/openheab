/**
 * MIRROR WORKER DISTRIBUTED LOCK — Prevent duplicate propagation in cluster
 */

import { createServiceClient } from '@/lib/supabase/service'
import { createHash } from 'crypto'

const LOCK_TTL_SECONDS = 60

/**
 * Acquire distributed lock for reference propagation
 * Uses database row-level lock (PostgreSQL advisory lock or row lock)
 */
export async function acquirePropagationLock(
  refHash: string,
  workerId: string
): Promise<{ acquired: boolean; lockId?: string }> {
  const supabase = createServiceClient()
  const lockId = createHash('sha256').update(refHash + workerId).digest('hex').slice(0, 16)
  const expiresAt = new Date(Date.now() + LOCK_TTL_SECONDS * 1000)

  // Try to insert lock record (idempotent)
  const { error } = await supabase.from('mirror_worker_locks').insert({
    lock_id: lockId,
    ref_hash: refHash,
    worker_id: workerId,
    expires_at: expiresAt.toISOString(),
    created_at: new Date().toISOString(),
  })

  if (error) {
    // Lock already exists (another worker has it)
    return { acquired: false }
  }

  return { acquired: true, lockId }
}

/**
 * Release propagation lock
 */
export async function releasePropagationLock(lockId: string): Promise<void> {
  const supabase = createServiceClient()
  try {
    await supabase
      .from('mirror_worker_locks')
      .delete()
      .eq('lock_id', lockId)
  } catch { /* Best-effort */ }
}

/**
 * Clean up expired locks (should be called periodically)
 */
export async function cleanupExpiredLocks(): Promise<number> {
  const supabase = createServiceClient()
  const { data } = await supabase
    .from('mirror_worker_locks')
    .delete()
    .lt('expires_at', new Date().toISOString())
    .select('lock_id')

  return data?.length || 0
}
