/**
 * PHASE 10: Chaos Hardening Helper Functions
 * 
 * Additional helper functions for chaos hardening
 */

import { createClient } from '@/lib/supabase/server'

/**
 * Check if an action is a duplicate
 */
export async function checkDuplicateAction(
  userId: string,
  executionId: string,
  idempotencyKey: string
): Promise<{
  isDuplicate: boolean
  existingActionId?: string
}> {
  const supabase = await createClient()

  try {
    // Check if action with same idempotency key exists
    const { data: existing } = await supabase
      .from('execution_actions')
      .select('id')
      .eq('user_id', userId)
      .eq('execution_id', executionId)
      .eq('idempotency_key', idempotencyKey)
      .limit(1)
      .single()

    if (existing) {
      return {
        isDuplicate: true,
        existingActionId: existing.id,
      }
    }

    return { isDuplicate: false }
  } catch (error) {
    // If no existing action found, not a duplicate
    return { isDuplicate: false }
  }
}

/**
 * Get execution state
 */
export async function getExecutionState(
  userId: string,
  executionId: string
): Promise<any> {
  const supabase = await createClient()

  const { data } = await supabase
    .from('execution_states')
    .select('*')
    .eq('user_id', userId)
    .eq('execution_id', executionId)
    .single()

  return data
}

/**
 * Update execution state
 */
export async function updateExecutionState(
  userId: string,
  executionId: string,
  updates: {
    status?: string
    currentStep?: string
    completedSteps?: string[]
    failedSteps?: string[]
  }
): Promise<void> {
  const supabase = await createClient()

  await supabase
    .from('execution_states')
    .update({
      ...updates,
      updated_at: new Date().toISOString(),
    })
    .eq('user_id', userId)
    .eq('execution_id', executionId)
}

/**
 * Save state snapshot
 */
export async function saveStateSnapshot(
  userId: string,
  executionId: string,
  state: any
): Promise<void> {
  const supabase = await createClient()

  await supabase
    .from('execution_state_snapshots')
    .insert({
      user_id: userId,
      execution_id: executionId,
      state_snapshot: state,
      created_at: new Date().toISOString(),
    })
}

/**
 * Check if step can be safely stopped
 */
export async function canSafelyStopStep(
  userId: string,
  executionId: string,
  stepId?: string
): Promise<boolean> {
  // For now, assume all steps can be safely stopped
  // In production, this would check step metadata
  return true
}
