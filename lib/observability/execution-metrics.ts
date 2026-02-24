/**
 * V6 — Execution Observability Layer
 * Track execution metrics (org_id_hash only, no PII)
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { createHash } from 'crypto'

export interface ExecutionMetric {
  org_id_hash: string
  execution_duration_ms: number
  plane_type: string
  success: boolean
  timeout: boolean
  retry_count: number
}

/**
 * Hash organization ID for privacy-preserving metrics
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
    execution_duration_ms: number
    plane_type: string
    success: boolean
    timeout?: boolean
    retry_count?: number
  }
): Promise<void> {
  const org_id_hash = hashOrgId(organizationId)
  
  try {
    await supabase
      .from('execution_metrics')
      .insert({
        org_id_hash,
        execution_duration_ms: metric.execution_duration_ms,
        plane_type: metric.plane_type,
        success: metric.success,
        timeout: metric.timeout ?? false,
        retry_count: metric.retry_count ?? 0,
      })
  } catch { /* Fail silently for metrics */ }
}

/**
 * Get execution metrics summary for organization
 */
export async function getExecutionMetricsSummary(
  supabase: SupabaseClient,
  organizationId: string,
  days: number = 7
): Promise<{
  average_duration_ms: number
  success_rate: number
  timeout_rate: number
  total_executions: number
}> {
  const org_id_hash = hashOrgId(organizationId)
  const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString()
  
  const { data } = await supabase
    .from('execution_metrics')
    .select('execution_duration_ms, success, timeout')
    .eq('org_id_hash', org_id_hash)
    .gte('created_at', cutoff)
  
  if (!data || data.length === 0) {
    return {
      average_duration_ms: 0,
      success_rate: 0,
      timeout_rate: 0,
      total_executions: 0,
    }
  }
  
  const total = data.length
  const successful = data.filter((m) => m.success).length
  const timedOut = data.filter((m) => m.timeout).length
  const totalDuration = data.reduce((sum, m) => sum + (m.execution_duration_ms ?? 0), 0)
  
  return {
    average_duration_ms: Math.round(totalDuration / total),
    success_rate: successful / total,
    timeout_rate: timedOut / total,
    total_executions: total,
  }
}
