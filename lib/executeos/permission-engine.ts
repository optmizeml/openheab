/**
 * PHASE 2: Permission Engine
 * 
 * Manages permission scopes, constraints, and consent for all actions.
 * Server-side enforcement - final arbiter for all permissions.
 */

import { createClient } from '@/lib/supabase/server'

export type PermissionScope = 
  | 'email_send'
  | 'email_read'
  | 'calendar_write'
  | 'calendar_read'
  | 'crm_read'
  | 'crm_write'
  | 'payments_read'
  | 'payments_write'
  | 'ads_manage'
  | 'social_post'
  | 'file_upload'
  | 'web_operator'
  | 'browser_automation'
  | 'api_access'

export interface PermissionConstraint {
  type: 'time_limited' | 'budget_limited' | 'rate_limited' | 'count_limited'
  value: number
  unit?: string // 'minutes', 'dollars', 'per_hour', 'total'
  expiresAt?: string // ISO timestamp
}

export interface PermissionGrant {
  id?: string
  userId: string
  scope: PermissionScope
  grantedAt: string
  expiresAt?: string
  constraints?: PermissionConstraint[]
  context?: {
    responsibilityId?: string
    contractId?: string
    reason?: string
  }
  approvedBy: 'user' | 'system' | 'policy'
}

export interface ConsentRequest {
  scopes: PermissionScope[]
  reason: string
  whatWillHappen: string[]
  constraints?: PermissionConstraint[]
  duration?: 'once' | 'this_responsibility' | '7_days' | '30_days' | 'forever'
  responsibilityId?: string
}

/**
 * Check if user has permission for a scope
 */
export async function hasPermission(
  userId: string,
  scope: PermissionScope,
  context?: {
    responsibilityId?: string
    contractId?: string
  }
): Promise<boolean> {
  const supabase = await createClient()
  
  // Check active grants
  const { data: grants } = await supabase
    .from('permission_grants')
    .select('*')
    .eq('user_id', userId)
    .eq('scope', scope)
    .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`)
  
  if (!grants || grants.length === 0) {
    return false
  }
  
  // Check if grant applies to this context
  for (const grant of grants) {
    const grantData = grant as any
    
    // If grant is scoped to a responsibility, check match
    if (grantData.context?.responsibilityId && context?.responsibilityId) {
      if (grantData.context.responsibilityId === context.responsibilityId) {
        return checkConstraints(grantData.constraints || [])
      }
    }
    
    // If grant is general (no context), it applies
    if (!grantData.context?.responsibilityId) {
      return checkConstraints(grantData.constraints || [])
    }
  }
  
  return false
}

/**
 * Check if constraints are satisfied
 */
function checkConstraints(constraints: PermissionConstraint[]): boolean {
  for (const constraint of constraints) {
    switch (constraint.type) {
      case 'time_limited':
        if (constraint.expiresAt && new Date(constraint.expiresAt) < new Date()) {
          return false
        }
        break
      
      case 'budget_limited':
        // Budget checking would be done separately (via cost ledger)
        // For now, just check expiry
        if (constraint.expiresAt && new Date(constraint.expiresAt) < new Date()) {
          return false
        }
        break
      
      case 'rate_limited':
        // Rate limiting would be checked separately (via rate limiter)
        // For now, just check expiry
        if (constraint.expiresAt && new Date(constraint.expiresAt) < new Date()) {
          return false
        }
        break
      
      case 'count_limited':
        // Count limiting would be checked separately (via usage tracker)
        // For now, just check expiry
        if (constraint.expiresAt && new Date(constraint.expiresAt) < new Date()) {
          return false
        }
        break
    }
  }
  
  return true
}

/**
 * Request consent for permissions
 */
export async function requestConsent(
  userId: string,
  request: ConsentRequest
): Promise<{
  granted: boolean
  grantId?: string
  requiresUserApproval: boolean
  consentModal?: {
    scopes: PermissionScope[]
    reason: string
    whatWillHappen: string[]
    duration: string
  }
}> {
  // Check if user has auto-approval enabled for these scopes
  const autoApprove = await checkAutoApprove(userId, request.scopes)
  
  if (autoApprove) {
    // Auto-grant permission
    const grantId = await grantPermission(userId, {
      scope: request.scopes[0], // For now, grant first scope
      constraints: request.constraints,
      context: {
        responsibilityId: request.responsibilityId,
        reason: request.reason,
      },
      duration: request.duration,
    })
    
    return {
      granted: true,
      grantId,
      requiresUserApproval: false,
    }
  }
  
  // Require user approval
  return {
    granted: false,
    requiresUserApproval: true,
    consentModal: {
      scopes: request.scopes,
      reason: request.reason,
      whatWillHappen: request.whatWillHappen,
      duration: request.duration || 'once',
    },
  }
}

/**
 * Grant permission
 */
export async function grantPermission(
  userId: string,
  options: {
    scope: PermissionScope
    constraints?: PermissionConstraint[]
    context?: {
      responsibilityId?: string
      contractId?: string
      reason?: string
    }
    duration?: 'once' | 'this_responsibility' | '7_days' | '30_days' | 'forever'
  }
): Promise<string> {
  const supabase = await createClient()
  
  // Calculate expiry based on duration
  let expiresAt: string | undefined
  if (options.duration && options.duration !== 'forever') {
    const now = new Date()
    switch (options.duration) {
      case 'once':
        // Expires after 1 hour for "once"
        expiresAt = new Date(now.getTime() + 60 * 60 * 1000).toISOString()
        break
      case 'this_responsibility':
        // Expires when responsibility completes (handled separately)
        expiresAt = undefined
        break
      case '7_days':
        expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString()
        break
      case '30_days':
        expiresAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString()
        break
    }
  }
  
  const { data, error } = await supabase
    .from('permission_grants')
    .insert({
      user_id: userId,
      scope: options.scope,
      granted_at: new Date().toISOString(),
      expires_at: expiresAt,
      constraints: options.constraints || [],
      context: options.context || {},
      approved_by: 'user',
    })
    .select('id')
    .single()
  
  if (error) {
    throw new Error(`Failed to grant permission: ${error.message}`)
  }
  
  return data.id
}

/**
 * Check if user has auto-approval enabled for scopes
 */
async function checkAutoApprove(
  userId: string,
  scopes: PermissionScope[]
): Promise<boolean> {
  const supabase = await createClient()
  
  // Check user preferences for auto-approval
  const { data: prefs } = await supabase
    .from('user_preferences')
    .select('auto_approve_scopes')
    .eq('user_id', userId)
    .single()
  
  if (!prefs) {
    return false
  }
  
  const autoApproveScopes = (prefs as any).auto_approve_scopes || []
  
  // Check if all requested scopes are in auto-approve list
  return scopes.every(scope => autoApproveScopes.includes(scope))
}

/**
 * Revoke permission
 */
export async function revokePermission(
  userId: string,
  grantId: string
): Promise<void> {
  const supabase = await createClient()
  
  const { error } = await supabase
    .from('permission_grants')
    .update({ expires_at: new Date().toISOString() })
    .eq('id', grantId)
    .eq('user_id', userId)
  
  if (error) {
    throw new Error(`Failed to revoke permission: ${error.message}`)
  }
}

/**
 * Get all active permissions for user
 */
export async function getUserPermissions(
  userId: string
): Promise<PermissionGrant[]> {
  const supabase = await createClient()
  
  const { data, error } = await supabase
    .from('permission_grants')
    .select('*')
    .eq('user_id', userId)
    .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`)
  
  if (error) {
    throw new Error(`Failed to get permissions: ${error.message}`)
  }
  
  return (data || []).map(grant => ({
    id: grant.id,
    userId: grant.user_id,
    scope: grant.scope as PermissionScope,
    grantedAt: grant.granted_at,
    expiresAt: grant.expires_at,
    constraints: grant.constraints as PermissionConstraint[],
    context: grant.context as any,
    approvedBy: grant.approved_by as 'user' | 'system' | 'policy',
  }))
}
