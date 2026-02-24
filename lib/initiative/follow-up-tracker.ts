/**
 * INITIATIVE ENGINE - Proactive Follow-up Tracking
 * 
 * PHASE 4: Track unfinished outcomes and re-check until resolved
 */

import { createClient } from '@/lib/supabase/server'
import { detectObligationCandidates } from './obligation-detection'

export type UnfinishedOutcomeType = 
  | 'refund_promised'
  | 'ticket_open'
  | 'pending_confirmation'
  | 'awaiting_response'

export interface UnfinishedOutcome {
  id: string
  userId: string
  goalId?: string
  outcomeType: UnfinishedOutcomeType
  domain?: string
  description: string
  expectedResolutionDate?: Date
  lastCheckedAt: Date
  checkCount: number
  resolvedAt?: Date
  metadata: Record<string, any>
}

/**
 * Create an unfinished outcome record
 */
export async function createUnfinishedOutcome(
  userId: string,
  outcome: {
    goalId?: string
    outcomeType: UnfinishedOutcomeType
    domain?: string
    description: string
    expectedResolutionDate?: Date
    metadata?: Record<string, any>
  }
): Promise<UnfinishedOutcome> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('unfinished_outcomes')
    .insert({
      user_id: userId,
      goal_id: outcome.goalId,
      outcome_type: outcome.outcomeType,
      domain: outcome.domain,
      description: outcome.description,
      expected_resolution_date: outcome.expectedResolutionDate?.toISOString(),
      metadata: outcome.metadata || {},
    })
    .select()
    .single()

  if (error) {
    throw new Error(`Failed to create unfinished outcome: ${error.message}`)
  }

  return mapToUnfinishedOutcome(data)
}

/**
 * Check all unfinished outcomes and attempt resolution
 */
export async function checkUnfinishedOutcomes(userId: string): Promise<void> {
  const supabase = await createClient()

  const { data: outcomes } = await supabase
    .from('unfinished_outcomes')
    .select('*')
    .eq('user_id', userId)
    .is('resolved_at', null)

  if (!outcomes || outcomes.length === 0) {
    return
  }

  for (const outcome of outcomes) {
    const daysSinceCheck = Math.floor(
      (Date.now() - new Date(outcome.last_checked_at).getTime()) / (24 * 60 * 60 * 1000)
    )

    // Re-check if it's been more than 1 day
    if (daysSinceCheck >= 1) {
      const resolved = await attemptResolution(userId, mapToUnfinishedOutcome(outcome))

      if (resolved) {
        await supabase
          .from('unfinished_outcomes')
          .update({
            resolved_at: new Date().toISOString(),
          })
          .eq('id', outcome.id)
      } else {
        // Update last checked time and increment check count
        await supabase
          .from('unfinished_outcomes')
          .update({
            last_checked_at: new Date().toISOString(),
            check_count: outcome.check_count + 1,
          })
          .eq('id', outcome.id)
      }
    }
  }

  // Re-run detection to pick up any new candidates from resolved outcomes
  await detectObligationCandidates(userId)
}

/**
 * Attempt to resolve an unfinished outcome
 */
async function attemptResolution(
  userId: string,
  outcome: UnfinishedOutcome
): Promise<boolean> {
  // This would integrate with browser operator or other capabilities
  // to check the actual status

  // For refund_promised: Check account/billing portal for refund status
  if (outcome.outcomeType === 'refund_promised') {
    // Would check billing portal for refund confirmation
    return false // Placeholder
  }

  // For ticket_open: Check support portal for ticket status
  if (outcome.outcomeType === 'ticket_open') {
    // Would check support portal for ticket resolution
    return false // Placeholder
  }

  // For pending_confirmation: Check for confirmation email or portal update
  if (outcome.outcomeType === 'pending_confirmation') {
    // Would check email or portal for confirmation
    return false // Placeholder
  }

  // For awaiting_response: Check email or portal for response
  if (outcome.outcomeType === 'awaiting_response') {
    // Would check email or portal for response
    return false // Placeholder
  }

  return false
}

/**
 * Mark an outcome as resolved
 */
export async function markOutcomeResolved(outcomeId: string): Promise<void> {
  const supabase = await createClient()

  await supabase
    .from('unfinished_outcomes')
    .update({
      resolved_at: new Date().toISOString(),
    })
    .eq('id', outcomeId)
}

// Helper functions

function mapToUnfinishedOutcome(row: any): UnfinishedOutcome {
  return {
    id: row.id,
    userId: row.user_id,
    goalId: row.goal_id,
    outcomeType: row.outcome_type,
    domain: row.domain,
    description: row.description,
    expectedResolutionDate: row.expected_resolution_date ? new Date(row.expected_resolution_date) : undefined,
    lastCheckedAt: new Date(row.last_checked_at),
    checkCount: row.check_count,
    resolvedAt: row.resolved_at ? new Date(row.resolved_at) : undefined,
    metadata: row.metadata || {},
  }
}
