/**
 * V6 — Role-Based Access Control
 * Check user role for organization
 */

import type { SupabaseClient } from '@supabase/supabase-js'

export type OrgRole = 'owner' | 'admin' | 'operator' | 'viewer'

export interface RoleCheckResult {
  allowed: boolean
  role?: OrgRole
  reason?: string
}

/**
 * Check if user has required role(s) for organization
 */
export async function checkOrgRole(
  supabase: SupabaseClient,
  userId: string,
  organizationId: string,
  requiredRoles: OrgRole[]
): Promise<RoleCheckResult> {
  const { data: roleRow } = await supabase
    .from('org_roles')
    .select('role')
    .eq('organization_id', organizationId)
    .eq('user_id', userId)
    .maybeSingle()
  
  if (!roleRow) {
    return {
      allowed: false,
      reason: 'No role assigned',
    }
  }
  
  const userRole = (roleRow as { role: OrgRole }).role
  
  // Role hierarchy: owner > admin > operator > viewer
  const roleHierarchy: Record<OrgRole, number> = {
    owner: 4,
    admin: 3,
    operator: 2,
    viewer: 1,
  }
  
  const userRoleLevel = roleHierarchy[userRole]
  const requiredLevel = Math.max(...requiredRoles.map((r) => roleHierarchy[r]))
  
  if (userRoleLevel >= requiredLevel) {
    return {
      allowed: true,
      role: userRole,
    }
  }
  
  return {
    allowed: false,
    role: userRole,
    reason: `Role ${userRole} does not have required permissions`,
  }
}
