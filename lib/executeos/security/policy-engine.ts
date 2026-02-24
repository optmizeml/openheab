/**
 * Permission Policy Engine
 * 
 * PHASE 21 — SECRETS VAULT + PERMISSION POLICY ENGINE
 * 
 * Permission policy engine:
 * - Who can run what
 * - Role-based access control
 * - Action-level permissions
 * - Policy evaluation
 */

import { createClient } from '@/lib/supabase/server'

export type PermissionAction = 
  | 'execute'
  | 'read'
  | 'write'
  | 'delete'
  | 'admin'
  | 'manage_secrets'
  | 'manage_team'
  | 'view_audit'

export type PermissionResource = 
  | 'execution'
  | 'secrets'
  | 'team'
  | 'audit'
  | 'settings'
  | '*'

export interface Permission {
  id: string
  userId: string
  role?: string
  action: PermissionAction
  resource: PermissionResource
  conditions?: Record<string, any> // Additional conditions
  granted: boolean
  createdAt: string
}

export interface Policy {
  id: string
  name: string
  description?: string
  rules: PolicyRule[]
  createdAt: string
  updatedAt: string
}

export interface PolicyRule {
  action: PermissionAction | PermissionAction[]
  resource: PermissionResource
  conditions?: Record<string, any>
  effect: 'allow' | 'deny'
}

/**
 * Check if user has permission
 */
export async function checkPermission(
  userId: string,
  action: PermissionAction,
  resource: PermissionResource,
  context?: Record<string, any>
): Promise<{ allowed: boolean; reason?: string }> {
  const supabase = await createClient()

  try {
    // Get user permissions
    const { data: permissions } = await supabase
      .from('user_permissions')
      .select('*')
      .eq('user_id', userId)
      .eq('granted', true)

    if (!permissions || permissions.length === 0) {
      return { allowed: false, reason: 'No permissions found' }
    }

    // Check for explicit permission
    const explicitPermission = permissions.find(
      p => (p.action === action || p.action === '*') && 
           (p.resource === resource || p.resource === '*')
    )

    if (explicitPermission) {
      // Check conditions
      if (explicitPermission.conditions) {
        const conditions = JSON.parse(explicitPermission.conditions)
        if (!evaluateConditions(conditions, context)) {
          return { allowed: false, reason: 'Conditions not met' }
        }
      }
      return { allowed: true }
    }

    // Check role-based permissions
    const { data: userRoles } = await supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', userId)

    if (userRoles && userRoles.length > 0) {
      for (const userRole of userRoles) {
        const rolePermission = await checkRolePermission(
          userRole.role,
          action,
          resource,
          context
        )
        if (rolePermission.allowed) {
          return rolePermission
        }
      }
    }

    return { allowed: false, reason: 'Permission denied' }
  } catch (error) {
    console.warn('Permission check failed:', error)
    return { allowed: false, reason: 'Permission check failed' }
  }
}

/**
 * Check role permission
 */
async function checkRolePermission(
  role: string,
  action: PermissionAction,
  resource: PermissionResource,
  context?: Record<string, any>
): Promise<{ allowed: boolean; reason?: string }> {
  const supabase = await createClient()

  try {
    // Get role policies
    const { data: policies } = await supabase
      .from('role_policies')
      .select('*')
      .eq('role', role)

    if (!policies || policies.length === 0) {
      return { allowed: false, reason: 'No policies for role' }
    }

    // Evaluate policies (first deny wins, then allow)
    for (const policy of policies) {
      const rules = JSON.parse(policy.rules)
      
      for (const rule of rules) {
        const actions = Array.isArray(rule.action) ? rule.action : [rule.action]
        const matchesAction = actions.includes(action) || actions.includes('*')
        const matchesResource = rule.resource === resource || rule.resource === '*'

        if (matchesAction && matchesResource) {
          // Check conditions
          if (rule.conditions && !evaluateConditions(rule.conditions, context)) {
            continue
          }

          if (rule.effect === 'deny') {
            return { allowed: false, reason: 'Denied by policy' }
          }
          if (rule.effect === 'allow') {
            return { allowed: true }
          }
        }
      }
    }

    return { allowed: false, reason: 'No matching policy' }
  } catch (error) {
    console.warn('Role permission check failed:', error)
    return { allowed: false, reason: 'Role check failed' }
  }
}

/**
 * Evaluate conditions
 */
function evaluateConditions(
  conditions: Record<string, any>,
  context?: Record<string, any>
): boolean {
  if (!context) {
    return Object.keys(conditions).length === 0
  }

  for (const [key, value] of Object.entries(conditions)) {
    if (context[key] !== value) {
      return false
    }
  }

  return true
}

/**
 * Grant permission to user
 */
export async function grantPermission(
  userId: string,
  action: PermissionAction,
  resource: PermissionResource,
  options?: {
    role?: string
    conditions?: Record<string, any>
  }
): Promise<Permission> {
  const supabase = await createClient()

  const permissionId = `permission_${Date.now()}_${Math.random().toString(36).substring(7)}`
  const permission: Permission = {
    id: permissionId,
    userId,
    role: options?.role,
    action,
    resource,
    conditions: options?.conditions,
    granted: true,
    createdAt: new Date().toISOString(),
  }

  await supabase.from('user_permissions').insert({
    id: permission.id,
    user_id: userId,
    role: permission.role,
    action: permission.action,
    resource: permission.resource,
    conditions: permission.conditions ? JSON.stringify(permission.conditions) : null,
    granted: permission.granted,
    created_at: permission.createdAt,
  })

  return permission
}

/**
 * Revoke permission from user
 */
export async function revokePermission(
  permissionId: string,
  userId: string
): Promise<boolean> {
  const supabase = await createClient()

  try {
    await supabase
      .from('user_permissions')
      .update({ granted: false })
      .eq('id', permissionId)
      .eq('user_id', userId)

    return true
  } catch (error) {
    console.warn('Failed to revoke permission:', error)
    return false
  }
}

/**
 * Assign role to user
 */
export async function assignRole(
  userId: string,
  role: string
): Promise<boolean> {
  const supabase = await createClient()

  try {
    // Check if already assigned
    const { data: existing } = await supabase
      .from('user_roles')
      .select('id')
      .eq('user_id', userId)
      .eq('role', role)
      .single()

    if (existing) {
      return true // Already assigned
    }

    await supabase.from('user_roles').insert({
      user_id: userId,
      role,
      assigned_at: new Date().toISOString(),
    })

    return true
  } catch (error) {
    console.warn('Failed to assign role:', error)
    return false
  }
}

/**
 * Create policy
 */
export async function createPolicy(
  name: string,
  rules: PolicyRule[],
  description?: string
): Promise<Policy> {
  const supabase = await createClient()

  const policyId = `policy_${Date.now()}_${Math.random().toString(36).substring(7)}`
  const now = new Date().toISOString()

  const policy: Policy = {
    id: policyId,
    name,
    description,
    rules,
    createdAt: now,
    updatedAt: now,
  }

  await supabase.from('policies').insert({
    id: policy.id,
    name: policy.name,
    description: policy.description,
    rules: JSON.stringify(policy.rules),
    created_at: policy.createdAt,
    updated_at: policy.updatedAt,
  })

  return policy
}

/**
 * Check if action is allowed (main entry point)
 */
export async function isActionAllowed(
  userId: string,
  action: string,
  resource: string,
  context?: Record<string, any>
): Promise<boolean> {
  const result = await checkPermission(
    userId,
    action as PermissionAction,
    resource as PermissionResource,
    context
  )
  return result.allowed
}
