// Sync locks to prevent concurrent syncs per user/integration
import { createServiceClient } from '@/lib/supabase/service'

const LOCK_TTL_SECONDS = 300 // 5 minutes

export async function acquireSyncLock(
  userId: string,
  integration: 'gmail' | 'slack' | 'calendar'
): Promise<{ acquired: boolean; lockId?: string }> {
  const supabase = createServiceClient()
  const lockKey = `sync_${integration}_${userId}`
  const expiresAt = new Date(Date.now() + LOCK_TTL_SECONDS * 1000).toISOString()

  try {
    // Try to acquire lock (this is best-effort using Supabase, proper locks would use Redis)
    // For now, we'll use a simple timestamp check in the sync endpoints
    const { data: existing } = await supabase
      .from('sync_locks')
      .select('*')
      .eq('lock_key', lockKey)
      .gt('expires_at', new Date().toISOString())
      .single()

    if (existing) {
      return { acquired: false }
    }

    // Acquire lock
    const { data: lock, error } = await supabase
      .from('sync_locks')
      .upsert({
        lock_key: lockKey,
        user_id: userId,
        integration,
        expires_at: expiresAt,
      }, {
        onConflict: 'lock_key',
      })
      .select()
      .single()

    if (error) {
      // Race condition - another process acquired it
      return { acquired: false }
    }

    return { acquired: true, lockId: lock?.id }
  } catch (error) {
    console.error('Sync lock acquisition error:', error)
    // On error, allow sync to proceed (fail open for reliability)
    return { acquired: true }
  }
}

export async function releaseSyncLock(lockId: string): Promise<void> {
  const supabase = createServiceClient()
  await supabase.from('sync_locks').delete().eq('id', lockId)
}
