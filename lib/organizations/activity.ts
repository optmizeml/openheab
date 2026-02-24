/**
 * PHASE 5: Organization Activity Log
 * 
 * Track all organization actions:
 * - created responsibility
 * - resolved blocked step
 * - cancelled run
 * - payment updates
 */

import { createClient } from '@/lib/supabase/server'

export type ActivityAction =
  | 'created_responsibility'
  | 'resolved_blocked_step'
  | 'cancelled_run'
  | 'payment_updated'
  | 'member_added'
  | 'member_removed'
  | 'member_role_changed'
  | 'responsibility_assigned'
  | 'responsibility_unassigned'

export interface OrganizationActivity {
  id: string
  organizationId: string
  userId: string
  action: ActivityAction
  entityType: string
  entityId?: string
  metadata?: Record<string, unknown>
  createdAt: string
}

/**
 * Log organization activity
 */
export async function logOrganizationActivity(
  organizationId: string,
  userId: string,
  action: ActivityAction,
  entityType: string,
  entityId?: string,
  metadata?: Record<string, unknown>
): Promise<void> {
  const supabase = await createClient()
  
  await supabase
    .from('organization_activity')
    .insert({
      organization_id: organizationId,
      user_id: userId,
      action,
      entity_type: entityType,
      entity_id: entityId || null,
      metadata: metadata || {},
    })
}

/**
 * Get organization activity
 */
export async function getOrganizationActivity(
  organizationId: string,
  limit: number = 50
): Promise<OrganizationActivity[]> {
  const supabase = await createClient()
  
  const { data: activities } = await supabase
    .from('organization_activity')
    .select('*')
    .eq('organization_id', organizationId)
    .order('created_at', { ascending: false })
    .limit(limit)
  
  return (activities || []).map(a => ({
    id: a.id,
    organizationId: a.organization_id,
    userId: a.user_id,
    action: a.action as ActivityAction,
    entityType: a.entity_type,
    entityId: a.entity_id || undefined,
    metadata: a.metadata || undefined,
    createdAt: a.created_at,
  }))
}
