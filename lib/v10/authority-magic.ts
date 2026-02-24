/**
 * V10 — "Handled Automatically" Compounding Loop
 * Subtle inline badge showing authority compression
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { createServiceClient } from '@/lib/supabase/service'
import { recordGrowthEvent } from '@/lib/metrics/growth-metrics'

const REQUIRED_SUCCESSFUL_EXECUTIONS = 3
const REQUIRED_TIME_WINDOW_DAYS = 7

/**
 * Check if authority magic should show for action_family
 */
export async function shouldShowAuthorityMagic(
  supabase: SupabaseClient,
  organizationId: string,
  actionFamily: string
): Promise<{
  shouldShow: boolean
  executionCount: number
  autoExecute: boolean
}> {
  const service = createServiceClient()
  const cutoff = new Date(Date.now() - REQUIRED_TIME_WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString()
  
  // Get execution history for this action_family
  const { data: executions } = await service
    .from('execution_events')
    .select('status, kind, created_at')
    .eq('organization_id', organizationId)
    .eq('action_family', actionFamily)
    .gte('created_at', cutoff)
    .order('created_at', { ascending: false })
    .limit(10)
  
  if (!executions || executions.length < REQUIRED_SUCCESSFUL_EXECUTIONS) {
    return {
      shouldShow: false,
      executionCount: executions?.length || 0,
      autoExecute: false,
    }
  }
  
  // Check last 3 executions
  const recentExecutions = executions.slice(0, REQUIRED_SUCCESSFUL_EXECUTIONS)
  const successful = recentExecutions.filter(
    (e: any) => e.status === 'completed' || e.kind === 'result'
  ).length
  const destructive = recentExecutions.filter((e: any) => e.kind === 'destructive').length
  const conflicts = recentExecutions.filter((e: any) => e.kind === 'conflict').length
  
  if (successful < REQUIRED_SUCCESSFUL_EXECUTIONS) {
    return {
      shouldShow: false,
      executionCount: successful,
      autoExecute: false,
    }
  }
  
  if (destructive > 0 || conflicts > 0) {
    return {
      shouldShow: false,
      executionCount: successful,
      autoExecute: false,
    }
  }
  
  // Check if already shown
  const { data: shown } = await service
    .from('authority_magic_shown')
    .select('id')
    .eq('organization_id', organizationId)
    .eq('action_family', actionFamily)
    .maybeSingle()
  
  if (shown) {
    // Already shown, check if should auto-execute (Pro tier)
    const { data: org } = await service
      .from('organizations')
      .select('profile_type')
      .eq('id', organizationId)
      .maybeSingle()
    
    const isPro = org?.profile_type === 'pro' || org?.profile_type === 'enterprise'
    
    return {
      shouldShow: false, // Don't show badge again
      executionCount: successful,
      autoExecute: isPro, // Auto-execute for Pro
    }
  }
  
  // Should show badge (first time)
  return {
    shouldShow: true,
    executionCount: successful,
    autoExecute: false, // Free users see badge but don't auto-execute
  }
}

/**
 * Mark authority magic as shown
 */
export async function markAuthorityMagicShown(
  supabase: SupabaseClient,
  organizationId: string,
  actionFamily: string
): Promise<void> {
  const service = createServiceClient()
  
  try {
    await service
      .from('authority_magic_shown')
      .insert({
        organization_id: organizationId,
        action_family: actionFamily,
      })
  } catch {
    // Ignore if already exists (unique constraint)
  }

  try {
    await recordGrowthEvent(supabase, organizationId, 'authority_magic_shown')
  } catch {
    // Best-effort; ignore
  }
}

/**
 * Check if action should auto-execute (Pro tier only)
 */
export async function shouldAutoExecute(
  supabase: SupabaseClient,
  organizationId: string,
  actionFamily: string
): Promise<boolean> {
  const service = createServiceClient()
  
  // Check org tier
  const { data: org } = await service
    .from('organizations')
    .select('profile_type')
    .eq('id', organizationId)
    .maybeSingle()
  
  const isPro = org?.profile_type === 'pro' || org?.profile_type === 'enterprise'
  if (!isPro) {
    return false // Free users don't auto-execute
  }
  
  // Check authority magic conditions
  const magicCheck = await shouldShowAuthorityMagic(supabase, organizationId, actionFamily)
  return magicCheck.autoExecute
}
