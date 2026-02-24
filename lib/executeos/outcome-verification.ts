/**
 * Outcome Verification
 * 
 * Verifies if outcomes for goals have been achieved.
 */

import { createClient } from '@/lib/supabase/server'

export type OutcomeStatus = 'pending' | 'success' | 'partial' | 'failed' | 'blocked'

export interface OutcomeVerification {
  status: OutcomeStatus
  notes?: string
  verifiedAt?: Date
}

/**
 * Verify outcome for a goal
 */
export async function verifyOutcome(
  goalId: string,
  runId: string,
  userId: string,
  intentText: string,
  events: any[]
): Promise<OutcomeVerification> {
  const supabase = await createClient()
  
  // Check if execution completed
  const completedEvents = events.filter(e => 
    e.kind === 'execution_completed' || e.kind === 'plan_step_completed'
  )
  
  const errorEvents = events.filter(e => 
    e.kind === 'error' || e.kind === 'execution_paused'
  )
  
  const blockedEvents = events.filter(e => 
    e.kind === 'integration_required' || e.kind === 'upgrade_required'
  )
  
  // Determine outcome status
  let status: OutcomeStatus = 'pending'
  let notes: string | undefined
  
  if (errorEvents.length > 0 && completedEvents.length === 0) {
    // Failed - errors and no completion
    status = 'failed'
    notes = 'Execution failed before completion. Check errors above.'
  } else if (blockedEvents.length > 0 && completedEvents.length === 0) {
    // Blocked - missing integration or upgrade
    status = 'blocked'
    const blocker = blockedEvents[0]
    if (blocker.kind === 'integration_required') {
      notes = `I paused because I need ${blocker.data?.requiredIntegration || 'an integration'} to continue.`
    } else if (blocker.kind === 'upgrade_required') {
      notes = 'I paused because you\'ve reached your plan limit. Upgrade to continue.'
    } else {
      notes = 'I paused. I need your help to continue.'
    }
  } else if (completedEvents.length > 0 && errorEvents.length > 0) {
    // Partial - some steps completed, but errors occurred
    status = 'partial'
    notes = 'Some steps completed, but there were issues. Check the timeline above.'
  } else if (completedEvents.length > 0) {
    // Success - steps completed without errors
    status = 'success'
    notes = 'All steps completed successfully.'
  } else {
    // Still pending
    status = 'pending'
    notes = 'Execution in progress...'
  }
  
  // Update goal with outcome status
  await supabase
    .from('goals')
    .update({
      outcome_status: status,
      outcome_notes: notes,
    })
    .eq('id', goalId)
  
  return {
    status,
    notes,
    verifiedAt: new Date(),
  }
}

/**
 * Check if outcome is met based on intent
 */
export async function checkOutcomeMet(
  goalId: string,
  intentText: string,
  events: any[]
): Promise<{ met: boolean; reason?: string }> {
  // Simple check: if execution completed, outcome is met
  const completedEvents = events.filter(e => 
    e.kind === 'execution_completed'
  )
  
  if (completedEvents.length > 0) {
    return { met: true, reason: 'Execution completed successfully' }
  }
  
  return { met: false, reason: 'Execution not yet completed' }
}
