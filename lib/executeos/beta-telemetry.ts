/**
 * Beta Telemetry
 * Phase 2: Real user telemetry (privacy-safe)
 */

import { createClient } from '@/lib/supabase/server'
import { anonymizeUserId } from './beta-mode'

export interface BetaTelemetryMetrics {
  time_to_first_hesitation_seconds?: number
  time_between_user_messages_seconds?: number
  stop_all_count?: number
  resumed_runs_count?: number
  repeated_instructions_count?: number
  day_2_return?: boolean
  responsibilities_delegated?: number
}

/**
 * Record telemetry for a goal/run
 */
export async function recordTelemetry(
  userId: string,
  goalId: string,
  runId: string,
  metrics: Partial<BetaTelemetryMetrics>
): Promise<void> {
  const supabase = await createClient()
  const anonymizedId = anonymizeUserId(userId)
  
  try {
    // Upsert telemetry record
    const { data: existing } = await supabase
      .from('beta_telemetry')
      .select('id')
      .eq('anonymized_user_id', anonymizedId)
      .eq('goal_id', goalId)
      .eq('run_id', runId)
      .single()
    
    if (existing) {
      // Update existing
      await supabase
        .from('beta_telemetry')
        .update({
          ...metrics,
          updated_at: new Date().toISOString(),
        })
        .eq('id', existing.id)
    } else {
      // Create new
      await supabase
        .from('beta_telemetry')
        .insert({
          anonymized_user_id: anonymizedId,
          goal_id: goalId,
          run_id: runId,
          ...metrics,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
    }
  } catch (error) {
    // Don't fail execution if telemetry fails
    console.error('Failed to record telemetry:', error)
  }
}

/**
 * Track time to first hesitation (approval/STOP/idle)
 */
export async function trackTimeToFirstHesitation(
  userId: string,
  goalId: string,
  runId: string,
  startTime: Date,
  hesitationEvent: 'approval' | 'stop' | 'idle'
): Promise<void> {
  const elapsedSeconds = Math.floor((Date.now() - startTime.getTime()) / 1000)
  
  await recordTelemetry(userId, goalId, runId, {
    time_to_first_hesitation_seconds: elapsedSeconds,
  })
}

/**
 * Track time between user messages
 */
export async function trackTimeBetweenMessages(
  userId: string,
  goalId: string,
  runId: string,
  lastMessageTime: Date
): Promise<void> {
  const elapsedSeconds = Math.floor((Date.now() - lastMessageTime.getTime()) / 1000)
  
  await recordTelemetry(userId, goalId, runId, {
    time_between_user_messages_seconds: elapsedSeconds,
  })
}

/**
 * Increment STOP ALL count
 */
export async function incrementStopAllCount(
  userId: string,
  goalId: string,
  runId: string
): Promise<void> {
  const supabase = await createClient()
  const anonymizedId = anonymizeUserId(userId)
  
  try {
    const { data: existing } = await supabase
      .from('beta_telemetry')
      .select('stop_all_count')
      .eq('anonymized_user_id', anonymizedId)
      .eq('goal_id', goalId)
      .eq('run_id', runId)
      .single()
    
    const currentCount = existing?.stop_all_count || 0
    
    await recordTelemetry(userId, goalId, runId, {
      stop_all_count: currentCount + 1,
    })
  } catch (error) {
    console.error('Failed to increment STOP ALL count:', error)
  }
}

/**
 * Increment resumed runs count
 */
export async function incrementResumedRunsCount(
  userId: string,
  goalId: string,
  runId: string
): Promise<void> {
  const supabase = await createClient()
  const anonymizedId = anonymizeUserId(userId)
  
  try {
    const { data: existing } = await supabase
      .from('beta_telemetry')
      .select('resumed_runs_count')
      .eq('anonymized_user_id', anonymizedId)
      .eq('goal_id', goalId)
      .eq('run_id', runId)
      .single()
    
    const currentCount = existing?.resumed_runs_count || 0
    
    await recordTelemetry(userId, goalId, runId, {
      resumed_runs_count: currentCount + 1,
    })
  } catch (error) {
    console.error('Failed to increment resumed runs count:', error)
  }
}

/**
 * Increment repeated instructions count
 */
export async function incrementRepeatedInstructionsCount(
  userId: string,
  goalId: string,
  runId: string
): Promise<void> {
  const supabase = await createClient()
  const anonymizedId = anonymizeUserId(userId)
  
  try {
    const { data: existing } = await supabase
      .from('beta_telemetry')
      .select('repeated_instructions_count')
      .eq('anonymized_user_id', anonymizedId)
      .eq('goal_id', goalId)
      .eq('run_id', runId)
      .single()
    
    const currentCount = existing?.repeated_instructions_count || 0
    
    await recordTelemetry(userId, goalId, runId, {
      repeated_instructions_count: currentCount + 1,
    })
  } catch (error) {
    console.error('Failed to increment repeated instructions count:', error)
  }
}

/**
 * Check and record day-2 return
 */
export async function checkDay2Return(userId: string): Promise<boolean> {
  const supabase = await createClient()
  const anonymizedId = anonymizeUserId(userId)
  
  try {
    // Get user's first goal creation time
    const { data: firstGoal } = await supabase
      .from('goals')
      .select('created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: true })
      .limit(1)
      .single()
    
    if (!firstGoal) return false
    
    const firstGoalDate = new Date(firstGoal.created_at)
    const now = new Date()
    const daysSinceFirstGoal = Math.floor((now.getTime() - firstGoalDate.getTime()) / (1000 * 60 * 60 * 24))
    
    // Check if user returned on day 2 (between 24-48 hours)
    if (daysSinceFirstGoal >= 1 && daysSinceFirstGoal < 2) {
      // Get all goals for this user and mark telemetry
      const { data: goals } = await supabase
        .from('goals')
        .select('id')
        .eq('user_id', userId)
      
      if (goals && goals.length > 0) {
        for (const goal of goals) {
          const { data: runs } = await supabase
            .from('execution_runs')
            .select('id')
            .eq('goal_id', goal.id)
            .limit(1)
          
          if (runs && runs.length > 0) {
            await recordTelemetry(userId, goal.id, runs[0].id, {
              day_2_return: true,
            })
          }
        }
      }
      
      return true
    }
    
    return false
  } catch (error) {
    console.error('Failed to check day-2 return:', error)
    return false
  }
}

/**
 * Record responsibilities delegated count
 */
export async function recordResponsibilitiesDelegated(
  userId: string,
  goalId: string,
  runId: string
): Promise<void> {
  const supabase = await createClient()
  
  try {
    // Count total goals for this user
    const { data: goals } = await supabase
      .from('goals')
      .select('id')
      .eq('user_id', userId)
    
    const count = goals?.length || 0
    
    await recordTelemetry(userId, goalId, runId, {
      responsibilities_delegated: count,
    })
  } catch (error) {
    console.error('Failed to record responsibilities delegated:', error)
  }
}
