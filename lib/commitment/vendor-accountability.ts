/**
 * COMMITMENT OWNERSHIP ENGINE - Vendor Accountability
 * 
 * PHASE 4: Automatic follow-ups for overdue commitments
 */

import { createClient } from '@/lib/supabase/server'
import { getCommitments } from './commitment-model'
import { createOperationItem } from '@/lib/inbox/operation-item'
import { executeGoal } from '@/lib/executeos/engine'

export type FollowUpType = 'email' | 'portal_check' | 'support_ticket' | 'escalation'

/**
 * Follow up on overdue commitments
 */
export async function followUpOnCommitments(organizationId: string): Promise<void> {
  const supabase = await createClient()

  // Get overdue commitments
  const commitments = await getCommitments(organizationId, {
    status: 'overdue',
  })

  for (const commitment of commitments) {
    // Check if follow-up already exists
    const { data: existingFollowUp } = await supabase
      .from('commitment_follow_ups')
      .select('id')
      .eq('commitment_id', commitment.id)
      .in('status', ['pending', 'executing'])
      .single()

    if (existingFollowUp) {
      continue // Already has pending follow-up
    }

    // Determine follow-up type based on commitment
    const followUpType = determineFollowUpType(commitment)

    // Create follow-up action
    await createFollowUpAction(organizationId, commitment, followUpType)
  }
}

/**
 * Determine appropriate follow-up type
 */
function determineFollowUpType(commitment: any): FollowUpType {
  if (commitment.category === 'billing' && commitment.domain) {
    return 'portal_check' // Check vendor portal for invoice
  }
  if (commitment.category === 'support') {
    return 'support_ticket' // Reopen or escalate ticket
  }
  if (commitment.ownerType === 'vendor') {
    return 'email' // Send follow-up email
  }
  return 'escalation' // Escalate to human operator
}

/**
 * Create and execute follow-up action
 */
async function createFollowUpAction(
  organizationId: string,
  commitment: any,
  followUpType: FollowUpType
): Promise<void> {
  const supabase = await createClient()

  // Get org owner/admin
  const { data: members } = await supabase
    .from('organization_members')
    .select('user_id')
    .eq('organization_id', organizationId)
    .in('role', ['owner', 'admin'])
    .limit(1)
    .single()

  if (!members) {
    return
  }

  const userId = members.user_id

  // Create follow-up record
  const { data: followUp } = await supabase
    .from('commitment_follow_ups')
    .insert({
      commitment_id: commitment.id,
      follow_up_type: followUpType,
      action_description: generateFollowUpDescription(commitment, followUpType),
      status: 'pending',
    })
    .select()
    .single()

  if (!followUp) {
    return
  }

  try {
    // Execute follow-up action
    const intent = generateFollowUpIntent(commitment, followUpType)
    const goalType = inferGoalTypeFromFollowUp(followUpType)

    const result = await executeGoal(userId, goalType as import('@/lib/executeos/engine').GoalType, {
      intent,
      domain: commitment.domain,
    })

    const terminal = (result as { terminal?: string; runId?: string }).terminal
    const runId = (result as { runId?: string }).runId
    if (terminal === 'COMPLETE' || terminal === 'COMPLETE_WITH_PROOF') {
      // Update follow-up status
      await supabase
        .from('commitment_follow_ups')
        .update({
          status: 'completed',
          execution_run_id: runId,
          completed_at: new Date().toISOString(),
        })
        .eq('id', followUp.id)

      // Create operation item for follow-up
      await createOperationItem(organizationId, {
        source: 'executionos',
        category: commitment.category,
        summary: `Follow-up completed: ${commitment.title}`,
        details: {
          commitment_id: commitment.id,
          follow_up_type: followUpType,
          execution_run_id: result.runId,
        },
        priority: 'medium',
      })
    } else {
      // Mark as failed
      await supabase
        .from('commitment_follow_ups')
        .update({ status: 'failed' })
        .eq('id', followUp.id)
    }
  } catch (error) {
    console.error('Failed to execute follow-up:', error)
    await supabase
      .from('commitment_follow_ups')
      .update({ status: 'failed' })
      .eq('id', followUp.id)
  }
}

/**
 * Generate follow-up description
 */
function generateFollowUpDescription(commitment: any, followUpType: FollowUpType): string {
  const overdueHours = Math.floor(
    (Date.now() - commitment.expectedNextOccurrence.getTime()) / (1000 * 60 * 60)
  )

  switch (followUpType) {
    case 'email':
      return `Send follow-up email for overdue commitment: ${commitment.title} (${overdueHours}h overdue)`
    case 'portal_check':
      return `Check vendor portal for missing ${commitment.title} (${overdueHours}h overdue)`
    case 'support_ticket':
      return `Reopen/escalate support ticket for ${commitment.title} (${overdueHours}h overdue)`
    case 'escalation':
      return `Escalate overdue commitment: ${commitment.title} (${overdueHours}h overdue)`
  }
}

/**
 * Generate follow-up intent
 */
function generateFollowUpIntent(commitment: any, followUpType: FollowUpType): string {
  const overdueHours = Math.floor(
    (Date.now() - commitment.expectedNextOccurrence.getTime()) / (1000 * 60 * 60)
  )

  switch (followUpType) {
    case 'email':
      return `Send follow-up email to ${commitment.domain} regarding overdue ${commitment.title}. Expected ${overdueHours} hours ago.`
    case 'portal_check':
      return `Check ${commitment.domain} portal for ${commitment.title}. Expected ${overdueHours} hours ago.`
    case 'support_ticket':
      return `Reopen or escalate support ticket for ${commitment.title}. Expected response ${overdueHours} hours ago.`
    case 'escalation':
      return `Escalate overdue commitment: ${commitment.title}. Expected ${overdueHours} hours ago.`
  }
}

/**
 * Infer goal type from follow-up type
 */
function inferGoalTypeFromFollowUp(followUpType: FollowUpType): string {
  const map: Record<FollowUpType, string> = {
    email: 'send_email',
    portal_check: 'verify_account',
    support_ticket: 'custom',
    escalation: 'custom',
  }
  return map[followUpType] || 'custom'
}
