/**
 * API Route Idempotency Support
 * 
 * PHASE 5: API Hardening - Idempotency on mutations
 * 
 * Ensures mutations can be safely retried without side effects
 */

import { createClient } from '@/lib/supabase/server'
import crypto from 'crypto'

/**
 * Check if request with idempotency key was already processed
 * Returns the existing result if found, null otherwise
 */
export async function checkIdempotency<T = any>(
  userId: string,
  idempotencyKey: string,
  operation: string
): Promise<{ processed: boolean; result?: T }> {
  if (!idempotencyKey) {
    return { processed: false }
  }

  try {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from('idempotency_keys')
      .select('result, created_at')
      .eq('user_id', userId)
      .eq('idempotency_key', idempotencyKey)
      .eq('operation', operation)
      .single()

    if (error || !data) {
      return { processed: false }
    }

    // Check if result is recent (within 24 hours)
    const createdAt = new Date(data.created_at)
    const now = new Date()
    const hoursSinceCreation = (now.getTime() - createdAt.getTime()) / (1000 * 60 * 60)

    if (hoursSinceCreation > 24) {
      // Too old, treat as new request
      return { processed: false }
    }

    return {
      processed: true,
      result: data.result as T,
    }
  } catch {
    return { processed: false }
  }
}

/**
 * Store idempotency key result
 */
export async function storeIdempotencyResult<T>(
  userId: string,
  idempotencyKey: string,
  operation: string,
  result: T
): Promise<void> {
  if (!idempotencyKey) {
    return
  }

  try {
    const supabase = await createClient()
    await supabase.from('idempotency_keys').insert({
      id: crypto.randomUUID(),
      user_id: userId,
      idempotency_key: idempotencyKey,
      operation,
      result: result as any,
      created_at: new Date().toISOString(),
    })
  } catch (error) {
    // Idempotency storage failure shouldn't break the request
    console.warn('Failed to store idempotency result:', error)
  }
}

/**
 * Generate idempotency key from request data
 */
export function generateIdempotencyKey(
  userId: string,
  operation: string,
  data: Record<string, any>
): string {
  const keyData = `${userId}:${operation}:${JSON.stringify(data)}`
  return crypto.createHash('sha256').update(keyData).digest('hex')
}
