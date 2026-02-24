/**
 * Auto-Proof Page Generation
 * 
 * Automatically creates proof pages after successful task completion
 * This is the viral growth mechanic - every completed task generates a shareable proof page
 */

import { createOutcomeReceipt } from './distribution-engine'
import { createClient } from '@/lib/supabase/server'

/**
 * Automatically create proof page after goal completion
 */
export async function autoCreateProofPage(
  goalId: string,
  runId: string,
  userId: string
): Promise<void> {
  try {
    const supabase = await createClient()

    // Get goal details
    const { data: goal } = await supabase
      .from('goals')
      .select('*')
      .eq('id', goalId)
      .single()

    if (!goal) {
      console.warn('Goal not found for proof page creation:', goalId)
      return
    }

    // Get execution events to calculate metrics
    const { data: events } = await supabase
      .from('execution_events')
      .select('*')
      .eq('run_id', runId)
      .order('created_at', { ascending: true })

    // Calculate actions completed
    const actionsCompleted = events?.filter(e => 
      e.kind === 'plan_step_completed' || 
      e.kind === 'action' ||
      e.kind === 'result'
    ).length || 0

    // Estimate time saved (5 minutes per action, minimum 10 minutes)
    const timeSaved = Math.max(10, actionsCompleted * 5)

    // Generate outcome description
    const outcome = goal.status === 'completed' 
      ? `Successfully completed: ${goal.intent_text}`
      : `Handled: ${goal.intent_text}`

    // Create proof bundle from events
    const proofBundle: Record<string, any> = {
      goalId,
      runId,
      events: events?.map(e => ({
        kind: e.kind,
        message: e.message,
        timestamp: e.created_at,
      })) || [],
      actionsCompleted,
      timeSaved,
    }

    // Only create proof page for successful completions
    if (goal.status === 'completed' && actionsCompleted > 0) {
      await createOutcomeReceipt(
        runId,
        userId,
        goal.intent_text || 'Task completed',
        outcome,
        actionsCompleted,
        timeSaved,
        proofBundle
      )

      console.log(`Auto-created proof page for goal ${goalId}`)
    }
  } catch (error) {
    // Don't fail execution if proof page creation fails
    console.warn('Failed to auto-create proof page:', error)
  }
}
