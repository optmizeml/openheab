/**
 * OPERATIONS INBOX LAYER - Notifications
 * 
 * PHASE 7: Notify about operational issues
 */

import { createClient } from '@/lib/supabase/server'
import type { OperationItem } from './operation-item'

/**
 * Send notification about operational issue
 */
export async function notifyOperationalIssue(
  userId: string,
  item: OperationItem
): Promise<void> {
  const supabase = await createClient()

  // Create notification
  await supabase
    .from('notifications')
    .insert({
      user_id: userId,
      type: 'operational_issue',
      title: 'Operational issue requires attention',
      message: `You have 1 operational issue to resolve: ${item.summary}`,
      metadata: {
        operationItemId: item.id,
        category: item.category,
        priority: item.priority,
      },
      read: false,
    })
}

/**
 * Generate daily digest
 */
export async function generateDailyDigest(organizationId: string): Promise<{
  handledBySystem: number
  handledByTeam: number
  awaitingAttention: number
  items: OperationItem[]
}> {
  const supabase = await createClient()

  const yesterday = new Date()
  yesterday.setDate(yesterday.getDate() - 1)
  yesterday.setHours(0, 0, 0, 0)

  // Get items from yesterday
  const { data: items } = await supabase
    .from('operation_items')
    .select('*')
    .eq('organization_id', organizationId)
    .gte('created_at', yesterday.toISOString())
    .lt('created_at', new Date().toISOString())

  const handledBySystem = items?.filter(i => i.handled_by === 'system' && i.status === 'resolved').length || 0
  const handledByTeam = items?.filter(i => i.handled_by === 'human' && i.status === 'resolved').length || 0
  const awaitingAttention = items?.filter(i => i.status !== 'resolved').length || 0

  return {
    handledBySystem,
    handledByTeam,
    awaitingAttention,
    items: (items || []).map(mapToOperationItem),
  }
}

/**
 * Send daily digest to org members
 */
export async function sendDailyDigest(organizationId: string): Promise<void> {
  const supabase = await createClient()

  const digest = await generateDailyDigest(organizationId)

  // Get org members
  const { data: members } = await supabase
    .from('organization_members')
    .select('user_id')
    .eq('organization_id', organizationId)
    .in('role', ['owner', 'admin', 'operator'])

  // Send digest to each member
  for (const member of members || []) {
    await supabase
      .from('notifications')
      .insert({
        user_id: member.user_id,
        type: 'daily_digest',
        title: 'Operations Daily Digest',
        message: `Handled by system: ${digest.handledBySystem}, Handled by team: ${digest.handledByTeam}, Awaiting attention: ${digest.awaitingAttention}`,
        metadata: {
          digest,
        },
        read: false,
      })
  }
}

// Helper function
function mapToOperationItem(row: any): OperationItem {
  return {
    id: row.id,
    organizationId: row.organization_id,
    source: row.source,
    category: row.category,
    summary: row.summary,
    details: row.details || {},
    status: row.status,
    assignedToUserId: row.assigned_to_user_id,
    handledBy: row.handled_by,
    relatedRunId: row.related_run_id,
    relatedGuaranteeId: row.related_guarantee_id,
    priority: row.priority,
    dueAt: row.due_at ? new Date(row.due_at) : undefined,
    resolvedAt: row.resolved_at ? new Date(row.resolved_at) : undefined,
    resolutionSummary: row.resolution_summary,
    resolutionProofId: row.resolution_proof_id,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  }
}
