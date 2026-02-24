/**
 * INITIATIVE ENGINE - Silent Execution Mode
 * 
 * PHASE 3: Execute proactive work without immediate notification
 */

import { createClient } from '@/lib/supabase/server'
import { executeGoal, type GoalType } from '@/lib/executeos/engine'
import { addToInitiativeFeed } from './initiative-feed'
import { observeAction } from './pattern-learning'

export interface SilentExecutionResult {
  success: boolean
  goalId?: string
  error?: string
}

/**
 * Execute a candidate silently (no progress UI, notify only after completion)
 */
export async function executeSilently(
  userId: string,
  candidateId: string
): Promise<SilentExecutionResult> {
  const supabase = await createClient()

  // Get candidate
  const { data: candidate } = await supabase
    .from('obligation_candidates')
    .select('*')
    .eq('id', candidateId)
    .eq('user_id', userId)
    .eq('actionability_status', 'safe_auto')
    .single()

  if (!candidate) {
    return { success: false, error: 'Candidate not found or not safe for auto-execution' }
  }

  // Convert candidate to goal intent
  const { goalType, intentText } = convertCandidateToGoal(candidate)

  try {
    // Execute goal (this runs without UI)
    const result = await executeGoal(
      userId,
      goalType,
      { intent: intentText, domain: candidate.domain }
    )

    if (result.success) {
      // Mark candidate as executed
      await supabase
        .from('obligation_candidates')
        .update({
          actionability_status: 'executed',
          executed_at: new Date().toISOString(),
          goal_id: result.goalId,
        })
        .eq('id', candidateId)

      // Add to initiative feed (notifies user after completion)
      await addToInitiativeFeed({
        userId,
        feedType: 'handled_automatically',
        title: `Handled: ${candidate.description}`,
        description: `Completed automatically without requiring your attention.`,
        domain: candidate.domain,
        goalId: result.goalId,
        obligationCandidateId: candidateId,
      })

      // PHASE 5: Observe action for pattern learning
      await observeAction(userId, candidate.type, candidate.domain).catch((error) => {
        console.warn('Failed to observe action for pattern learning:', error)
      })

      return { success: true, goalId: result.goalId }
    } else {
      // Execution failed - mark for review
      await supabase
        .from('obligation_candidates')
        .update({
          actionability_status: 'medium_approval', // Require approval for retry
        })
        .eq('id', candidateId)

      return { success: false, error: result.error ?? 'Execution failed' }
    }
  } catch (error) {
    // Mark for review on error
    await supabase
      .from('obligation_candidates')
      .update({
        actionability_status: 'medium_approval',
      })
      .eq('id', candidateId)

    return { success: false, error: error instanceof Error ? error.message : 'Unknown error' }
  }
}

/**
 * Process all safe_auto candidates and execute them silently
 */
export async function processSilentExecutions(userId: string): Promise<void> {
  const supabase = await createClient()

  const { data: candidates } = await supabase
    .from('obligation_candidates')
    .select('*')
    .eq('user_id', userId)
    .eq('actionability_status', 'safe_auto')
    .limit(5) // Process max 5 at a time to avoid overload

  if (!candidates || candidates.length === 0) {
    return
  }

  // Execute in sequence (not parallel) to avoid overwhelming the system
  for (const candidate of candidates) {
    await executeSilently(userId, candidate.id)
    // Small delay between executions
    await new Promise(resolve => setTimeout(resolve, 1000))
  }
}

// Helper functions

function convertCandidateToGoal(candidate: any): { goalType: GoalType; intentText: string } {
  const type = candidate.type
  const domain = candidate.domain || ''
  const description = candidate.description

  // Map candidate types to goal types and intents
  switch (type) {
    case 'refund_pending':
      return {
        goalType: 'CUSTOM_EXECUTION',
        intentText: `Follow up on refund for ${domain || 'recent purchase'}`,
      }
    case 'trial_ending':
      return {
        goalType: 'CUSTOM_EXECUTION',
        intentText: `Cancel trial subscription for ${domain}`,
      }
    case 'invoice_available':
      return {
        goalType: 'CUSTOM_EXECUTION',
        intentText: `Download invoice from ${domain}`,
      }
    case 'price_increase':
      return {
        goalType: 'CUSTOM_EXECUTION',
        intentText: `Review price increase for ${domain}`,
      }
    case 'account_inactivity':
      return {
        goalType: 'CUSTOM_EXECUTION',
        intentText: `Verify account status for ${domain}`,
      }
    case 'ticket_open':
      return {
        goalType: 'CUSTOM_EXECUTION',
        intentText: `Check status of support ticket for ${domain}`,
      }
    case 'confirmation_needed':
      return {
        goalType: 'CUSTOM_EXECUTION',
        intentText: `Confirm pending action for ${domain}`,
      }
    case 'response_awaiting':
      return {
        goalType: 'CUSTOM_EXECUTION',
        intentText: `Check for response from ${domain}`,
      }
    default:
      return {
        goalType: 'CUSTOM_EXECUTION',
        intentText: description,
      }
  }
}
