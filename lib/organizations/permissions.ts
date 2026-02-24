/**
 * PHASE 2: Permission System
 * 
 * Define permissions for organization roles:
 * - owner: full control
 * - admin: manage responsibilities + members
 * - operator: respond to needs_you and approvals
 * - viewer: read-only
 */

import { createClient } from '@/lib/supabase/server'

export type OrganizationRole = 'owner' | 'admin' | 'operator' | 'viewer'

export interface OrganizationPermission {
  canManageMembers: boolean
  canManageResponsibilities: boolean
  canRespondToNeeds: boolean
  canApproveActions: boolean
  canViewActivity: boolean
  canManageBilling: boolean
}

/**
 * Get user's role in an organization
 */
export async function getUserOrganizationRole(
  userId: string,
  organizationId: string
): Promise<OrganizationRole | null> {
  const supabase = await createClient()
  
  const { data: member } = await supabase
    .from('organization_members')
    .select('role')
    .eq('organization_id', organizationId)
    .eq('user_id', userId)
    .single()
  
  if (!member) {
    return null
  }
  
  return member.role as OrganizationRole
}

/**
 * Check if user is owner of organization
 */
export async function isOrganizationOwner(
  userId: string,
  organizationId: string
): Promise<boolean> {
  const supabase = await createClient()
  
  const { data: org } = await supabase
    .from('organizations')
    .select('owner_user_id')
    .eq('id', organizationId)
    .single()
  
  return org?.owner_user_id === userId
}

/**
 * Get permissions for a role
 */
export function getRolePermissions(role: OrganizationRole | null): OrganizationPermission {
  if (!role) {
    return {
      canManageMembers: false,
      canManageResponsibilities: false,
      canRespondToNeeds: false,
      canApproveActions: false,
      canViewActivity: false,
      canManageBilling: false,
    }
  }
  
  switch (role) {
    case 'owner':
      return {
        canManageMembers: true,
        canManageResponsibilities: true,
        canRespondToNeeds: true,
        canApproveActions: true,
        canViewActivity: true,
        canManageBilling: true,
      }
    
    case 'admin':
      return {
        canManageMembers: true,
        canManageResponsibilities: true,
        canRespondToNeeds: true,
        canApproveActions: true,
        canViewActivity: true,
        canManageBilling: false,
      }
    
    case 'operator':
      return {
        canManageMembers: false,
        canManageResponsibilities: false,
        canRespondToNeeds: true,
        canApproveActions: true,
        canViewActivity: true,
        canManageBilling: false,
      }
    
    case 'viewer':
      return {
        canManageMembers: false,
        canManageResponsibilities: false,
        canRespondToNeeds: false,
        canApproveActions: false,
        canViewActivity: true,
        canManageBilling: false,
      }
  }
}

/**
 * Check if user has permission for an action
 */
export async function checkOrganizationPermission(
  userId: string,
  organizationId: string,
  permission: keyof OrganizationPermission
): Promise<boolean> {
  const role = await getUserOrganizationRole(userId, organizationId)
  const permissions = getRolePermissions(role)
  return permissions[permission]
}

/**
 * Require permission or throw error
 */
export async function requireOrganizationPermission(
  userId: string,
  organizationId: string,
  permission: keyof OrganizationPermission
): Promise<void> {
  const hasPermission = await checkOrganizationPermission(userId, organizationId, permission)
  if (!hasPermission) {
    throw new Error(`Permission denied: ${permission} required`)
  }
}
