/**
 * V6 — First Command Optimization
 * Track first_command_success_rate
 * If failure_rate > 40%, log warning in internal health endpoint
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { createHash } from 'crypto'

const FIRST_COMMAND_FAILURE_THRESHOLD = 0.4 // 40%

/**
 * Hash organization ID for privacy
 */
function hashOrgId(organizationId: string): string {
  return createHash('sha256').update(organizationId).digest('hex').substring(0, 16)
}

/**
 * Record first command attempt
 */
export async function recordFirstCommandAttempt(
  supabase: SupabaseClient,
  organizationId: string,
  success: boolean
): Promise<void> {
  const org_id_hash = hashOrgId(organizationId)
  
  try {
    await supabase
      .from('first_command_metrics')
      .insert({
        org_id_hash,
        success,
        created_at: new Date().toISOString(),
      })
  } catch { /* Fail silently for metrics */ }
}

/**
 * Get first command success rate
 */
export async function getFirstCommandSuccessRate(
  supabase: SupabaseClient,
  organizationId: string,
  days: number = 7
): Promise<{ success_rate: number; total: number; failure_rate: number }> {
  const org_id_hash = hashOrgId(organizationId)
  const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString()
  
  const { data } = await supabase
    .from('first_command_metrics')
    .select('success')
    .eq('org_id_hash', org_id_hash)
    .gte('created_at', cutoff)
  
  if (!data || data.length === 0) {
    return {
      success_rate: 0,
      total: 0,
      failure_rate: 0,
    }
  }
  
  const total = data.length
  const successful = data.filter((m) => m.success).length
  const failure_rate = (total - successful) / total
  
  return {
    success_rate: successful / total,
    total,
    failure_rate,
  }
}

/**
 * Check if first command failure rate exceeds threshold
 */
export async function checkFirstCommandHealth(
  supabase: SupabaseClient,
  organizationId: string
): Promise<{ healthy: boolean; failure_rate: number; warning?: string }> {
  const metrics = await getFirstCommandSuccessRate(supabase, organizationId, 7)
  
  if (metrics.total === 0) {
    return {
      healthy: true,
      failure_rate: 0,
    }
  }
  
  if (metrics.failure_rate > FIRST_COMMAND_FAILURE_THRESHOLD) {
    return {
      healthy: false,
      failure_rate: metrics.failure_rate,
      warning: `First command failure rate (${(metrics.failure_rate * 100).toFixed(1)}%) exceeds threshold (${(FIRST_COMMAND_FAILURE_THRESHOLD * 100).toFixed(1)}%)`,
    }
  }
  
  return {
    healthy: true,
    failure_rate: metrics.failure_rate,
  }
}
