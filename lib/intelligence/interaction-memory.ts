/**
 * PHASE 1: Interaction Memory
 * 
 * Record successful/failed actions, selectors, navigation paths
 * Shared across all users
 */

import { createClient } from '@/lib/supabase/server'

export interface SiteInteractionPattern {
  id: string
  domain: string
  goalType: string
  successfulActions: Array<{
    action: string
    selector?: string
    timestamp: string
  }>
  failedActions: Array<{
    action: string
    selector?: string
    error?: string
    timestamp: string
  }>
  selectorHints: string[]
  navigationPaths: Array<{
    from: string
    to: string
    method: string
  }>
  lastVerifiedAt: string
  confidenceScore: number
  usageCount: number
}

/**
 * Record successful interaction
 */
export async function recordSuccessfulInteraction(
  domain: string,
  goalType: string,
  action: {
    action: string
    selector?: string
    navigationPath?: Array<{ from: string; to: string; method: string }>
  }
): Promise<void> {
  const supabase = await createClient()
  
  // Get or create pattern
  const { data: existing } = await supabase
    .from('site_interaction_patterns')
    .select('*')
    .eq('domain', domain)
    .eq('goal_type', goalType)
    .single()
  
  const now = new Date().toISOString()
  
  if (existing) {
    // Update existing pattern
    const successfulActions = [
      ...(existing.successful_actions || []),
      {
        action: action.action,
        selector: action.selector,
        timestamp: now,
      },
    ]
    
    const navigationPaths = action.navigationPath
      ? [
          ...(existing.navigation_paths || []),
          ...action.navigationPath,
        ]
      : existing.navigation_paths || []
    
    // Update confidence (success increases confidence)
    const totalAttempts = (existing.successful_actions || []).length + (existing.failed_actions || []).length + 1
    const successCount = successfulActions.length
    const confidenceScore = totalAttempts > 0 ? successCount / totalAttempts : 0.5
    
    await supabase
      .from('site_interaction_patterns')
      .update({
        successful_actions: successfulActions,
        navigation_paths: navigationPaths,
        confidence_score: confidenceScore,
        usage_count: (existing.usage_count || 0) + 1,
        last_verified_at: now,
        updated_at: now,
      })
      .eq('id', existing.id)
  } else {
    // Create new pattern
    await supabase
      .from('site_interaction_patterns')
      .insert({
        domain,
        goal_type: goalType,
        successful_actions: [{
          action: action.action,
          selector: action.selector,
          timestamp: now,
        }],
        navigation_paths: action.navigationPath || [],
        confidence_score: 1.0, // First success = high confidence
        usage_count: 1,
      })
  }
}

/**
 * Record failed interaction
 */
export async function recordFailedInteraction(
  domain: string,
  goalType: string,
  action: {
    action: string
    selector?: string
    error?: string
  }
): Promise<void> {
  const supabase = await createClient()
  
  const { data: existing } = await supabase
    .from('site_interaction_patterns')
    .select('*')
    .eq('domain', domain)
    .eq('goal_type', goalType)
    .single()
  
  const now = new Date().toISOString()
  
  if (existing) {
    const failedActions = [
      ...(existing.failed_actions || []),
      {
        action: action.action,
        selector: action.selector,
        error: action.error,
        timestamp: now,
      },
    ]
    
    // Update confidence (failure decreases confidence)
    const totalAttempts = (existing.successful_actions || []).length + failedActions.length
    const successCount = (existing.successful_actions || []).length
    const confidenceScore = totalAttempts > 0 ? successCount / totalAttempts : 0.5
    
    await supabase
      .from('site_interaction_patterns')
      .update({
        failed_actions: failedActions,
        confidence_score: confidenceScore,
        usage_count: (existing.usage_count || 0) + 1,
        updated_at: now,
      })
      .eq('id', existing.id)
  } else {
    // Create new pattern with failure
    await supabase
      .from('site_interaction_patterns')
      .insert({
        domain,
        goal_type: goalType,
        failed_actions: [{
          action: action.action,
          selector: action.selector,
          error: action.error,
          timestamp: now,
        }],
        confidence_score: 0.0, // First failure = low confidence
        usage_count: 1,
      })
  }
}

/**
 * Get interaction pattern for domain/goal
 */
export async function getInteractionPattern(
  domain: string,
  goalType: string
): Promise<SiteInteractionPattern | null> {
  const supabase = await createClient()
  
  const { data } = await supabase
    .from('site_interaction_patterns')
    .select('*')
    .eq('domain', domain)
    .eq('goal_type', goalType)
    .single()
  
  if (!data) {
    return null
  }
  
  return {
    id: data.id,
    domain: data.domain,
    goalType: data.goal_type,
    successfulActions: data.successful_actions || [],
    failedActions: data.failed_actions || [],
    selectorHints: data.selector_hints || [],
    navigationPaths: data.navigation_paths || [],
    lastVerifiedAt: data.last_verified_at,
    confidenceScore: parseFloat(data.confidence_score || '0.5'),
    usageCount: data.usage_count || 0,
  }
}
