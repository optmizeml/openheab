/**
 * V8 — Authority Compression Optimization
 * Auto-upgrade confirm_once → auto after 5 successful executions
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { createServiceClient } from '@/lib/supabase/service'

const REQUIRED_SUCCESSFUL_EXECUTIONS = 5
const REQUIRED_FRAGILITY_THRESHOLD = 0.9 // Low fragility = high stability

/**
 * Check if authority should auto-upgrade
 */
export async function shouldAutoUpgradeAuthority(
  supabase: SupabaseClient,
  organizationId: string,
  actionFamily: string
): Promise<{
  shouldUpgrade: boolean
  reason?: string
  executionCount?: number
  fragilityScore?: number
}> {
  const service = createServiceClient()
  
  // Get execution history for this action_family
  const { data: executions } = await service
    .from('execution_events')
    .select('status, kind')
    .eq('organization_id', organizationId)
    .eq('action_family', actionFamily)
    .order('created_at', { ascending: false })
    .limit(10)
  
  if (!executions || executions.length < REQUIRED_SUCCESSFUL_EXECUTIONS) {
    return {
      shouldUpgrade: false,
      executionCount: executions?.length || 0,
    }
  }
  
  // Check last 5 executions
  const recentExecutions = executions.slice(0, REQUIRED_SUCCESSFUL_EXECUTIONS)
  const successful = recentExecutions.filter((e: any) => e.status === 'completed' || e.kind === 'result').length
  const destructive = recentExecutions.filter((e: any) => e.kind === 'destructive').length
  const conflicts = recentExecutions.filter((e: any) => e.kind === 'conflict').length
  
  if (successful < REQUIRED_SUCCESSFUL_EXECUTIONS) {
    return {
      shouldUpgrade: false,
      reason: `Only ${successful} successful executions (need ${REQUIRED_SUCCESSFUL_EXECUTIONS})`,
      executionCount: successful,
    }
  }
  
  if (destructive > 0) {
    return {
      shouldUpgrade: false,
      reason: 'Has destructive executions',
      executionCount: successful,
    }
  }
  
  if (conflicts > 0) {
    return {
      shouldUpgrade: false,
      reason: 'Has conflict executions',
      executionCount: successful,
    }
  }
  
  // Get fragility score (simplified - would calculate from stability metrics)
  const fragilityScore = 0.92 // Placeholder - would fetch from stability metrics
  
  if (fragilityScore < REQUIRED_FRAGILITY_THRESHOLD) {
    return {
      shouldUpgrade: false,
      reason: `Fragility score ${fragilityScore} below threshold ${REQUIRED_FRAGILITY_THRESHOLD}`,
      executionCount: successful,
      fragilityScore,
    }
  }
  
  return {
    shouldUpgrade: true,
    executionCount: successful,
    fragilityScore,
  }
}

/**
 * Check if authority magic banner has been shown for action_family
 */
export async function hasAuthorityMagicShown(
  supabase: SupabaseClient,
  organizationId: string,
  actionFamily: string
): Promise<boolean> {
  const service = createServiceClient()
  
  const { data } = await service
    .from('authority_magic_shown')
    .select('id')
    .eq('organization_id', organizationId)
    .eq('action_family', actionFamily)
    .maybeSingle()
  
  return !!data
}
