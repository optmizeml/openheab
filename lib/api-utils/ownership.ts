/**
 * API Route Ownership Validation
 * 
 * Ensures resources belong to the requesting user
 * PHASE 5: API Hardening - Ownership checks for all resource mutations
 */

import { createClient } from '@/lib/supabase/server'

/**
 * Verify action belongs to user
 */
export async function verifyActionOwnership(
  userId: string,
  actionId: string
): Promise<boolean> {
  try {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from('execution_actions')
      .select('user_id')
      .eq('id', actionId)
      .eq('user_id', userId)
      .single()
    
    return !error && !!data
  } catch {
    return false
  }
}

/**
 * Verify memory/belief belongs to user
 */
export async function verifyMemoryOwnership(
  userId: string,
  beliefId: string
): Promise<boolean> {
  try {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from('world_model_beliefs')
      .select('user_id')
      .eq('id', beliefId)
      .eq('user_id', userId)
      .single()
    
    return !error && !!data
  } catch {
    return false
  }
}

/**
 * Verify reversal belongs to user
 */
export async function verifyReversalOwnership(
  userId: string,
  actionId: string
): Promise<boolean> {
  try {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from('action_reversals')
      .select('user_id')
      .eq('action_id', actionId)
      .eq('user_id', userId)
      .single()
    
    return !error && !!data
  } catch {
    return false
  }
}

/**
 * Verify goal belongs to user
 */
export async function verifyGoalOwnership(
  userId: string,
  goalId: string
): Promise<boolean> {
  try {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from('goals')
      .select('user_id')
      .eq('id', goalId)
      .eq('user_id', userId)
      .single()
    
    return !error && !!data
  } catch {
    return false
  }
}

/**
 * Verify run belongs to user (via goal)
 */
export async function verifyRunOwnership(
  userId: string,
  runId: string
): Promise<boolean> {
  try {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from('execution_runs')
      .select('goal_id, goals!inner(user_id)')
      .eq('id', runId)
      .single()
    
    if (error || !data) return false
    
    // Check if goal belongs to user
    // Supabase returns goals as array when using !inner, but we expect single
    const goals = data.goals as { user_id: string }[] | { user_id: string }
    const goal = Array.isArray(goals) ? goals[0] : goals
    return goal?.user_id === userId
  } catch {
    return false
  }
}

/**
 * Verify step belongs to user (via run -> goal)
 */
export async function verifyStepOwnership(
  userId: string,
  stepId: string
): Promise<boolean> {
  try {
    const supabase = await createClient()
    // Use a simpler query: get step's run, then check goal ownership
    const { data: step, error: stepError } = await supabase
      .from('plan_steps')
      .select('run_id')
      .eq('id', stepId)
      .single()
    
    if (stepError || !step) return false
    
    // Get run's goal
    const { data: run, error: runError } = await supabase
      .from('execution_runs')
      .select('goal_id')
      .eq('id', step.run_id)
      .single()
    
    if (runError || !run) return false
    
    // Check goal ownership
    return await verifyGoalOwnership(userId, run.goal_id)
  } catch {
    return false
  }
}
