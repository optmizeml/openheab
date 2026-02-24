/**
 * V6 — Scalability: Backpressure and Exponential Backoff
 */

import type { SupabaseClient } from '@supabase/supabase-js'

const BACKPRESSURE_THRESHOLD = 100 // Max queued jobs per org
const INITIAL_BACKOFF_MS = 1000
const MAX_BACKOFF_MS = 60000

/**
 * Check backpressure (queue length > threshold)
 */
export async function checkBackpressure(
  supabase: SupabaseClient,
  organizationId: string
): Promise<{ blocked: boolean; queueLength: number; reason?: string }> {
  const { count } = await supabase
    .from('execution_jobs_v6')
    .select('id', { count: 'exact', head: true })
    .eq('organization_id', organizationId)
    .eq('status', 'queued')
  
  const queueLength = count ?? 0
  
  if (queueLength >= BACKPRESSURE_THRESHOLD) {
    return {
      blocked: true,
      queueLength,
      reason: `Queue length (${queueLength}) exceeds threshold (${BACKPRESSURE_THRESHOLD})`,
    }
  }
  
  return {
    blocked: false,
    queueLength,
  }
}

/**
 * Calculate exponential backoff delay
 */
export function calculateBackoffDelay(attemptCount: number): number {
  const delay = INITIAL_BACKOFF_MS * Math.pow(2, attemptCount)
  return Math.min(delay, MAX_BACKOFF_MS)
}

/**
 * Get retry delay for failed job
 */
export function getRetryDelay(attemptCount: number): number {
  return calculateBackoffDelay(attemptCount)
}
