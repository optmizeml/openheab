/**
 * V8 — Backpressure & Concurrency
 */

import type { SupabaseClient } from '@supabase/supabase-js'

export const MAX_CONCURRENT_BROWSER_PER_ORG = 2
export const MAX_CONCURRENT_RUNTIME_PER_ORG = 2
export const MAX_QUEUED_PER_ORG = 10

/**
 * Check concurrency limits for organization
 */
export async function checkConcurrencyLimits(
  supabase: SupabaseClient,
  organizationId: string,
  plane: 'browser' | 'runtime'
): Promise<{ allowed: boolean; reason?: string; queueDepth?: number }> {
  const service = supabase as any // Service client
  
  // Check running jobs
  const { count: runningCount } = await service
    .from('execution_jobs_v6')
    .select('id', { count: 'exact', head: true })
    .eq('organization_id', organizationId)
    .eq('status', 'running')
    .eq('plane_type', plane)
  
  const maxConcurrent = plane === 'browser' ? MAX_CONCURRENT_BROWSER_PER_ORG : MAX_CONCURRENT_RUNTIME_PER_ORG
  
  if ((runningCount ?? 0) >= maxConcurrent) {
    return {
      allowed: false,
      reason: `Maximum ${maxConcurrent} concurrent ${plane} executions reached`,
      queueDepth: runningCount ?? 0,
    }
  }
  
  // Check queue depth
  const { count: queuedCount } = await service
    .from('execution_jobs_v6')
    .select('id', { count: 'exact', head: true })
    .eq('organization_id', organizationId)
    .eq('status', 'queued')
  
  if ((queuedCount ?? 0) >= MAX_QUEUED_PER_ORG) {
    return {
      allowed: false,
      reason: 'Queue is full. System is busy. Trying again shortly.',
      queueDepth: queuedCount ?? 0,
    }
  }
  
  return {
    allowed: true,
    queueDepth: (queuedCount ?? 0) + (runningCount ?? 0),
  }
}

/**
 * Calculate exponential backoff delay
 */
export function calculateBackoffDelay(attemptCount: number): number {
  const baseDelay = 1000 // 1 second
  const maxDelay = 60000 // 60 seconds
  const delay = baseDelay * Math.pow(2, attemptCount)
  return Math.min(delay, maxDelay)
}

/**
 * Record queue metrics
 */
export async function recordQueueMetric(
  supabase: SupabaseClient,
  organizationId: string,
  metric: 'queue_depth' | 'queue_rejection'
): Promise<void> {
  const service = supabase as any
  const org_id_hash = organizationId.substring(0, 16) // Simplified hash
  try {
    await service
      .from('queue_metrics')
      .insert({
        org_id_hash,
        metric_type: metric,
        created_at: new Date().toISOString(),
      })
  } catch { /* Fail silently for metrics */ }
}
