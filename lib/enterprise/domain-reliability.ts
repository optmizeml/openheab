/**
 * PHASE 6: Domain Reliability Panel
 * 
 * For each connected site show:
 * - success rate
 * - last failure
 * - last manual assist
 * - average time
 */

import { createClient } from '@/lib/supabase/server'

export interface DomainReliabilityMetrics {
  domain: string
  successCount: number
  failureCount: number
  manualAssistCount: number
  totalRuns: number
  successRate: number
  lastSuccessAt?: string
  lastFailureAt?: string
  lastManualAssistAt?: string
  averageDurationMs?: number
}

/**
 * Update domain reliability metrics after a run
 */
export async function updateDomainReliability(
  domain: string,
  runResult: 'success' | 'failure' | 'manual_assist',
  durationMs: number,
  organizationId?: string,
  userId?: string
): Promise<void> {
  const supabase = await createClient()
  
  const key = organizationId || userId
  if (!key) {
    return // Can't track without org or user
  }
  
  // Get current metrics
  const { data: existing } = await supabase
    .from('domain_reliability_metrics')
    .select('*')
    .eq('domain', domain)
    .eq(organizationId ? 'organization_id' : 'user_id', key)
    .single()
  
  const now = new Date().toISOString()
  
  if (existing) {
    // Update existing
    const updates: any = {
      total_runs: existing.total_runs + 1,
      updated_at: now,
    }
    
    if (runResult === 'success') {
      updates.success_count = existing.success_count + 1
      updates.last_success_at = now
    } else if (runResult === 'failure') {
      updates.failure_count = existing.failure_count + 1
      updates.last_failure_at = now
    } else if (runResult === 'manual_assist') {
      updates.manual_assist_count = existing.manual_assist_count + 1
      updates.last_manual_assist_at = now
    }
    
    // Update average duration
    const totalDuration = (existing.average_duration_ms || 0) * existing.total_runs + durationMs
    updates.average_duration_ms = Math.round(totalDuration / updates.total_runs)
    
    await supabase
      .from('domain_reliability_metrics')
      .update(updates)
      .eq('domain', domain)
      .eq(organizationId ? 'organization_id' : 'user_id', key)
  } else {
    // Create new
    await supabase
      .from('domain_reliability_metrics')
      .insert({
        domain,
        organization_id: organizationId || null,
        user_id: userId || null,
        success_count: runResult === 'success' ? 1 : 0,
        failure_count: runResult === 'failure' ? 1 : 0,
        manual_assist_count: runResult === 'manual_assist' ? 1 : 0,
        total_runs: 1,
        last_success_at: runResult === 'success' ? now : null,
        last_failure_at: runResult === 'failure' ? now : null,
        last_manual_assist_at: runResult === 'manual_assist' ? now : null,
        average_duration_ms: durationMs,
      })
  }
}

/**
 * Get domain reliability metrics
 */
export async function getDomainReliability(
  organizationId?: string,
  userId?: string
): Promise<DomainReliabilityMetrics[]> {
  const supabase = await createClient()
  
  let query = supabase
    .from('domain_reliability_metrics')
    .select('*')
  
  if (organizationId) {
    query = query.eq('organization_id', organizationId)
  } else if (userId) {
    query = query.eq('user_id', userId)
  } else {
    return []
  }
  
  const { data: metrics } = await query.order('updated_at', { ascending: false })
  
  return (metrics || []).map(m => ({
    domain: m.domain,
    successCount: m.success_count,
    failureCount: m.failure_count,
    manualAssistCount: m.manual_assist_count,
    totalRuns: m.total_runs,
    successRate: m.total_runs > 0 
      ? (m.success_count / m.total_runs) * 100 
      : 0,
    lastSuccessAt: m.last_success_at || undefined,
    lastFailureAt: m.last_failure_at || undefined,
    lastManualAssistAt: m.last_manual_assist_at || undefined,
    averageDurationMs: m.average_duration_ms || undefined,
  }))
}
