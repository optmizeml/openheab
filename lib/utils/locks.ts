// Concurrency locks for preventing duplicate orchestrator/sync runs
import { createServiceClient } from '@/lib/supabase/service'

export type LockType = 'orchestrator' | 'gmail_sync' | 'calendar_sync' | 'slack_sync' | 'command'

const DEFAULT_LOCK_TTL_SECONDS = 300 // 5 minutes default TTL
const MAX_LOCK_TTL_SECONDS = 3600 // 1 hour maximum

interface AcquireLockOptions {
  ttlSeconds?: number
  metadata?: Record<string, any>
}

interface LockResult {
  acquired: boolean
  lockId?: string
  error?: string
}

/**
 * Acquire a lock for a specific operation
 * Returns lock ID if acquired, null if already locked
 */
export async function acquireLock(
  userId: string,
  lockType: LockType,
  lockKey: string,
  options: AcquireLockOptions = {}
): Promise<LockResult> {
  const supabase = createServiceClient()
  const ttlSeconds = Math.min(options.ttlSeconds || DEFAULT_LOCK_TTL_SECONDS, MAX_LOCK_TTL_SECONDS)
  const expiresAt = new Date(Date.now() + ttlSeconds * 1000).toISOString()

  try {
    // Clean up expired locks first
    await cleanupExpiredLocks()

    // Try to insert lock
    const { data, error } = await supabase
      .from('execution_locks')
      .insert({
        user_id: userId,
        lock_type: lockType,
        lock_key: lockKey,
        expires_at: expiresAt,
        metadata: options.metadata || {},
      })
      .select()
      .single()

    if (error) {
      // If unique constraint violation, lock is already held
      if (error.code === '23505') {
        return { acquired: false, error: 'Lock already acquired' }
      }
      throw error
    }

    return { acquired: true, lockId: data.id }
  } catch (error: any) {
    // Check if it's a unique constraint violation (lock already exists)
    if (error.code === '23505') {
      return { acquired: false, error: 'Lock already acquired' }
    }
    throw error
  }
}

/**
 * Release a lock by ID
 */
export async function releaseLock(lockId: string): Promise<void> {
  const supabase = createServiceClient()
  await supabase.from('execution_locks').delete().eq('id', lockId)
}

/**
 * Release a lock by user/type/key
 */
export async function releaseLockByKey(
  userId: string,
  lockType: LockType,
  lockKey: string
): Promise<void> {
  const supabase = createServiceClient()
  await supabase
    .from('execution_locks')
    .delete()
    .eq('user_id', userId)
    .eq('lock_type', lockType)
    .eq('lock_key', lockKey)
}

/**
 * Check if a lock exists (without acquiring)
 */
export async function isLocked(
  userId: string,
  lockType: LockType,
  lockKey: string
): Promise<boolean> {
  const supabase = createServiceClient()

  // Clean up expired locks first
  await cleanupExpiredLocks()

  const { data } = await supabase
    .from('execution_locks')
    .select('id')
    .eq('user_id', userId)
    .eq('lock_type', lockType)
    .eq('lock_key', lockKey)
    .single()

  return !!data
}

/**
 * Clean up expired locks (should be called periodically)
 */
export async function cleanupExpiredLocks(): Promise<void> {
  const supabase = createServiceClient()
  await supabase.from('execution_locks').delete().lt('expires_at', new Date().toISOString())
}

/**
 * Auto-release lock helper (use with try/finally)
 */
export async function withLock<T>(
  userId: string,
  lockType: LockType,
  lockKey: string,
  fn: (lockId: string) => Promise<T>,
  options: AcquireLockOptions = {}
): Promise<T> {
  const lockResult = await acquireLock(userId, lockType, lockKey, options)

  if (!lockResult.acquired) {
    throw new Error(`Failed to acquire lock: ${lockResult.error}`)
  }

  const lockId = lockResult.lockId!
  try {
    return await fn(lockId)
  } finally {
    await releaseLock(lockId)
  }
}
