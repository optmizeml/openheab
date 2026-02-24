/**
 * PHASE 3: Shared Responsibilities
 * 
 * Responsibilities can be personal or organization-owned
 * Organization responsibilities:
 * - visible to members
 * - needs_you can be resolved by any operator
 * - proof stories visible internally
 */

import { createClient } from '@/lib/supabase/server'
import { checkOrganizationPermission } from './permissions'

export interface SharedResponsibility {
  id: string
  organizationId?: string
  userId: string
  outcome: string
  domain: string
  state: string
  assignedToUserId?: string
}

/**
 * Get responsibilities visible to a user (personal + organization)
 */
export async function getVisibleResponsibilities(userId: string): Promise<SharedResponsibility[]> {
  const supabase = await createClient()
  
  // Get user's organizations
  const { data: memberships } = await supabase
    .from('organization_members')
    .select('organization_id')
    .eq('user_id', userId)
  
  const organizationIds = (memberships || []).map(m => m.organization_id)
  
  // Get personal responsibilities
  const { data: personal } = await supabase
    .from('responsibilities')
    .select('id, user_id, outcome, domain, state, organization_id')
    .eq('user_id', userId)
    .is('organization_id', null)
  
  // Get organization responsibilities
  let orgResponsibilities: any[] = []
  if (organizationIds.length > 0) {
    const { data: org } = await supabase
      .from('responsibilities')
      .select('id, user_id, outcome, domain, state, organization_id')
      .in('organization_id', organizationIds)
    
    orgResponsibilities = org || []
  }
  
  // Get assignments
  const allResponsibilityIds = [
    ...(personal || []).map(r => r.id),
    ...orgResponsibilities.map(r => r.id),
  ]
  
  const assignmentsMap = new Map<string, string>()
  if (allResponsibilityIds.length > 0) {
    const { data: assignments } = await supabase
      .from('responsibility_assignments')
      .select('responsibility_id, assigned_to_user_id')
      .in('responsibility_id', allResponsibilityIds)
    
    for (const assignment of (assignments || [])) {
      assignmentsMap.set(assignment.responsibility_id, assignment.assigned_to_user_id)
    }
  }
  
  // Combine and format
  const all = [
    ...(personal || []).map(r => ({
      id: r.id,
      userId: r.user_id,
      organizationId: r.organization_id || undefined,
      outcome: r.outcome,
      domain: r.domain,
      state: r.state,
      assignedToUserId: assignmentsMap.get(r.id),
    })),
    ...orgResponsibilities.map(r => ({
      id: r.id,
      userId: r.user_id,
      organizationId: r.organization_id,
      outcome: r.outcome,
      domain: r.domain,
      state: r.state,
      assignedToUserId: assignmentsMap.get(r.id),
    })),
  ]
  
  return all
}

/**
 * Check if user can resolve needs_you for a responsibility
 */
export async function canResolveNeedsYou(
  userId: string,
  responsibilityId: string
): Promise<boolean> {
  const supabase = await createClient()
  
  // Get responsibility
  const { data: responsibility } = await supabase
    .from('responsibilities')
    .select('user_id, organization_id')
    .eq('id', responsibilityId)
    .single()
  
  if (!responsibility) {
    return false
  }
  
  // Personal responsibility - only owner can resolve
  if (!responsibility.organization_id) {
    return responsibility.user_id === userId
  }
  
  // Organization responsibility - any operator can resolve
  const hasPermission = await checkOrganizationPermission(
    userId,
    responsibility.organization_id,
    'canRespondToNeeds'
  )
  
  return hasPermission
}

/**
 * Get users who should be notified for a needs_you event
 */
export async function getNeedsYouRecipients(responsibilityId: string): Promise<string[]> {
  const supabase = await createClient()
  
  // Check if responsibility is assigned
  const { data: assignment } = await supabase
    .from('responsibility_assignments')
    .select('assigned_to_user_id')
    .eq('responsibility_id', responsibilityId)
    .single()
  
  if (assignment?.assigned_to_user_id) {
    // Only notify assignee
    return [assignment.assigned_to_user_id]
  }
  
  // Get responsibility
  const { data: responsibility } = await supabase
    .from('responsibilities')
    .select('user_id, organization_id')
    .eq('id', responsibilityId)
    .single()
  
  if (!responsibility) {
    return []
  }
  
  // Personal responsibility - notify owner
  if (!responsibility.organization_id) {
    return [responsibility.user_id]
  }
  
  // Organization responsibility - notify all operators
  const { data: operators } = await supabase
    .from('organization_members')
    .select('user_id')
    .eq('organization_id', responsibility.organization_id)
    .in('role', ['owner', 'admin', 'operator'])
  
  return (operators || []).map(m => m.user_id)
}
