/**
 * EXECUTIONOS — ENTITLEMENT SYSTEM
 * 
 * All runtime permission checks use entitlements, NOT plan names
 */

import { createClient } from '@/lib/supabase/server'

export type EntitlementFeature = 
  | 'execution'
  | 'monitors'
  | 'responsibilities'
  | 'priority_execution'
  | 'history_access'

export interface Entitlement {
  userId: string
  feature: EntitlementFeature
  allowed: boolean
  limitValue?: number
  updatedAt: string
}

export interface EntitlementCheck {
  allowed: boolean
  reason?: string
  limitValue?: number
  currentUsage?: number
}

/**
 * Check if user has entitlement for a feature
 */
export async function checkEntitlement(
  userId: string,
  feature: EntitlementFeature
): Promise<EntitlementCheck> {
  const supabase = await createClient()
  
  // Get entitlement
  const { data: entitlement } = await supabase
    .from('entitlements')
    .select('*')
    .eq('user_id', userId)
    .eq('feature', feature)
    .single()
  
  if (!entitlement || !entitlement.allowed) {
    return {
      allowed: false,
      reason: `Feature "${feature}" is not enabled for your account`,
    }
  }
  
  // Check limit if applicable
  if (entitlement.limit_value != null) {
    const currentUsage = await getCurrentUsage(userId, feature)
    if (currentUsage >= entitlement.limit_value) {
      return {
        allowed: false,
        reason: `Limit reached for "${feature}" (${entitlement.limit_value})`,
        limitValue: entitlement.limit_value,
        currentUsage,
      }
    }
    
    return {
      allowed: true,
      limitValue: entitlement.limit_value,
      currentUsage,
    }
  }
  
  return {
    allowed: true,
  }
}

/**
 * Get current usage for a feature
 */
async function getCurrentUsage(userId: string, feature: EntitlementFeature): Promise<number> {
  const supabase = await createClient()
  const now = new Date()
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
  
  switch (feature) {
    case 'execution':
      const { count: executionCount } = await supabase
        .from('execution_runs')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', userId)
        .gte('created_at', monthStart.toISOString())
      return executionCount || 0
    
    case 'monitors':
      const { count: monitorCount } = await supabase
        .from('responsibilities')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', userId)
        .eq('cadence', 'forever')
      return monitorCount || 0
    
    case 'responsibilities':
      const { count: respCount } = await supabase
        .from('responsibilities')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', userId)
        .in('state', ['stable', 'scaling', 'under_converting'])
      return respCount || 0
    
    default:
      return 0
  }
}

/**
 * Set entitlement for a user
 */
export async function setEntitlement(
  userId: string,
  feature: EntitlementFeature,
  allowed: boolean,
  limitValue?: number
): Promise<void> {
  const supabase = await createClient()
  
  await supabase
    .from('entitlements')
    .upsert({
      user_id: userId,
      feature,
      allowed,
      limit_value: limitValue || null,
      updated_at: new Date().toISOString(),
    })
}

/**
 * Get all entitlements for a user
 */
export async function getUserEntitlements(userId: string): Promise<Entitlement[]> {
  const supabase = await createClient()
  
  const { data: entitlements } = await supabase
    .from('entitlements')
    .select('*')
    .eq('user_id', userId)
  
  return (entitlements || []).map(e => ({
    userId: e.user_id,
    feature: e.feature as EntitlementFeature,
    allowed: e.allowed,
    limitValue: e.limit_value || undefined,
    updatedAt: e.updated_at,
  }))
}

/**
 * Activate entitlements for a plan
 */
export async function activatePlanEntitlements(
  userId: string,
  planId: string
): Promise<void> {
  // Define plan entitlements
  const planEntitlements: Record<string, Partial<Record<EntitlementFeature, { allowed: boolean; limitValue?: number }>>> = {
    'free': {
      execution: { allowed: true, limitValue: 10 },
      monitors: { allowed: true, limitValue: 3 },
      responsibilities: { allowed: true, limitValue: 5 },
      priority_execution: { allowed: false },
      history_access: { allowed: true },
    },
    'pro': {
      execution: { allowed: true, limitValue: 100 },
      monitors: { allowed: true, limitValue: 20 },
      responsibilities: { allowed: true, limitValue: 50 },
      priority_execution: { allowed: true },
      history_access: { allowed: true },
    },
    'elite': {
      execution: { allowed: true }, // Unlimited
      monitors: { allowed: true }, // Unlimited
      responsibilities: { allowed: true }, // Unlimited
      priority_execution: { allowed: true },
      history_access: { allowed: true },
    },
  }
  
  const entitlements = planEntitlements[planId] || planEntitlements['free']
  
  // Set all entitlements for the plan
  for (const [feature, config] of Object.entries(entitlements)) {
    await setEntitlement(
      userId,
      feature as EntitlementFeature,
      config.allowed || false,
      config.limitValue
    )
  }
}
