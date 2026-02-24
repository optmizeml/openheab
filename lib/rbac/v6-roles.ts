/**
 * V6 — Role-Based Access Control
 */

import type { SupabaseClient } from '@supabase/supabase-js'

export type OrgRole = 'owner' | 'admin' | 'operator' | 'viewer'

/**
 * Check if user has required role in organization
 */
export async function checkOrgRole(
  supabase: SupabaseClient,
  userId: string,
  organizationId: string,
  requiredRoles: OrgRole[]
): Promise<boolean> {
  const { data: role } = await supabase
    .from('org_roles')
    .select('role')
    .eq('organization_id', organizationId)
    .eq('user_id', userId)
    .maybeSingle()
  
  if (!role) return false
  
  const userRole = (role as { role: OrgRole }).role
  
  // Role hierarchy: owner > admin > operator > viewer
  const roleHierarchy: Record<OrgRole, number> = {
    owner: 4,
    admin: 3,
    operator: 2,
    viewer: 1,
  }
  
  const userLevel = roleHierarchy[userRole]
  const requiredLevel = Math.max(...requiredRoles.map((r) => roleHierarchy[r]))
  
  return userLevel >= requiredLevel
}
