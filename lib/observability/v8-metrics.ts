/**
 * V8 — Observability Layer
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { createHash } from 'crypto'

/**
 * Hash organization ID for privacy
 */
function hashOrgId(organizationId: string): string {
  return createHash('sha256').update(organizationId).digest('hex').substring(0, 16)
}

/**
 * Record execution metric
 */
export async function recordExecutionMetric(
  supabase: SupabaseClient,
  organizationId: string,
  metric: {
    execution_id?: string
    plane: string
    duration_ms: number
    success: boolean
    failure_reason?: string
  }
): Promise<void> {
  const org_id_hash = hashOrgId(organizationId)
  try {
    await supabase
      .from('execution_metrics')
      .insert({
        execution_id: metric.execution_id,
        org_id_hash,
        plane: metric.plane,
        duration_ms: metric.duration_ms,
        success: metric.success,
        failure_reason: metric.failure_reason,
      })
  } catch { /* Fail silently for metrics */ }
}

/**
 * Get operator health metrics
 */
export async function getOperatorHealthMetrics(
  supabase: SupabaseClient,
  organizationId: string
): Promise<{
  first_command_success_rate: number
  browser_failure_rate: number
  runtime_failure_rate: number
  queue_depth: number
  drift_rate_7d: number
  fragility_avg: number
}> {
  const org_id_hash = hashOrgId(organizationId)
  const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()
  
  // Get execution metrics
  const { data: metrics } = await supabase
    .from('execution_metrics')
    .select('plane, success, failure_reason')
    .eq('org_id_hash', org_id_hash)
    .gte('created_at', cutoff)
  
  const total = metrics?.length || 0
  const browserMetrics = metrics?.filter((m) => m.plane === 'browser') || []
  const runtimeMetrics = metrics?.filter((m) => m.plane === 'runtime') || []
  
  const browserTotal = browserMetrics.length
  const browserFailures = browserMetrics.filter((m) => !m.success).length
  const browserFailureRate = browserTotal > 0 ? browserFailures / browserTotal : 0
  
  const runtimeTotal = runtimeMetrics.length
  const runtimeFailures = runtimeMetrics.filter((m) => !m.success).length
  const runtimeFailureRate = runtimeTotal > 0 ? runtimeFailures / runtimeTotal : 0
  
  // Get queue depth
  const service = supabase as any
  const { count: queueDepth } = await service
    .from('execution_jobs_v6')
    .select('id', { count: 'exact', head: true })
    .eq('organization_id', organizationId)
    .eq('status', 'queued')
  
  // Get drift rate (simplified)
  const driftRate = 0.05 // Placeholder - would calculate from drift events
  
  // Get fragility avg (simplified)
  const fragilityAvg = 0.92 // Placeholder - would calculate from stability metrics
  
  // Get first command success rate
  const { data: firstCommandMetrics } = await supabase
    .from('first_command_metrics')
    .select('success')
    .eq('org_id_hash', org_id_hash)
    .gte('created_at', cutoff)
  
  const firstCommandTotal = firstCommandMetrics?.length || 0
  const firstCommandSuccess = firstCommandMetrics?.filter((m) => m.success).length || 0
  const firstCommandSuccessRate = firstCommandTotal > 0 ? firstCommandSuccess / firstCommandTotal : 1.0
  
  return {
    first_command_success_rate: firstCommandSuccessRate,
    browser_failure_rate: browserFailureRate,
    runtime_failure_rate: runtimeFailureRate,
    queue_depth: queueDepth ?? 0,
    drift_rate_7d: driftRate,
    fragility_avg: fragilityAvg,
  }
}
