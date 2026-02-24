/**
 * Execution Memory System
 * Learns from outcomes to improve future executions
 */

import { createClient } from '@/lib/supabase/server'

export interface ExecutionMemory {
  whatWorked: Record<string, any>
  whatFailed: Record<string, any>
  userPreferences: Record<string, any>
  responsePatterns: Record<string, any>
}

/**
 * Get execution memory for a user and goal type
 */
export async function getExecutionMemory(
  userId: string,
  goalType?: string
): Promise<ExecutionMemory> {
  const supabase = await createClient()

  const { data, error } = await supabase.rpc('get_execution_memory', {
    p_user_id: userId,
    p_goal_type: goalType || null,
  })

  if (error || !data || data.length === 0) {
    return {
      whatWorked: {},
      whatFailed: {},
      userPreferences: {},
      responsePatterns: {},
    }
  }

  const memory = data[0]
  return {
    whatWorked: memory.what_worked || {},
    whatFailed: memory.what_failed || {},
    userPreferences: memory.user_preferences || {},
    responsePatterns: memory.response_patterns || {},
  }
}

/**
 * Record successful execution pattern
 */
export async function recordSuccess(
  userId: string,
  goalType: string,
  pattern: {
    approach?: string
    message?: string
    timing?: string
    result?: any
  }
): Promise<void> {
  const supabase = await createClient()
  const memory = await getExecutionMemory(userId, goalType)

  const whatWorked = {
    ...memory.whatWorked,
    [Date.now().toString()]: pattern,
  }

  await supabase.rpc('update_execution_memory', {
    p_user_id: userId,
    p_goal_type: goalType,
    p_what_worked: whatWorked,
  })
}

/**
 * Record failed execution pattern
 */
export async function recordFailure(
  userId: string,
  goalType: string,
  pattern: {
    approach?: string
    message?: string
    error?: string
    reason?: string
  }
): Promise<void> {
  const supabase = await createClient()
  const memory = await getExecutionMemory(userId, goalType)

  const whatFailed = {
    ...memory.whatFailed,
    [Date.now().toString()]: pattern,
  }

  await supabase.rpc('update_execution_memory', {
    p_user_id: userId,
    p_goal_type: goalType,
    p_what_failed: whatFailed,
  })
}

/**
 * Record user preference
 */
export async function recordPreference(
  userId: string,
  goalType: string,
  preference: {
    key: string
    value: any
  }
): Promise<void> {
  const supabase = await createClient()
  const memory = await getExecutionMemory(userId, goalType)

  const userPreferences = { ...memory.userPreferences }
  
  // If value is null, delete the preference
  if (preference.value === null || preference.value === undefined) {
    delete userPreferences[preference.key]
  } else {
    userPreferences[preference.key] = preference.value
  }

  await supabase.rpc('update_execution_memory', {
    p_user_id: userId,
    p_goal_type: goalType,
    p_user_preferences: userPreferences,
  })
}

/**
 * Record response pattern
 */
export async function recordResponsePattern(
  userId: string,
  goalType: string,
  pattern: {
    recipient?: string
    responseType?: 'positive' | 'negative' | 'neutral'
    keywords?: string[]
    timing?: string
  }
): Promise<void> {
  const supabase = await createClient()
  const memory = await getExecutionMemory(userId, goalType)

  const responsePatterns = {
    ...memory.responsePatterns,
    [Date.now().toString()]: pattern,
  }

  await supabase.rpc('update_execution_memory', {
    p_user_id: userId,
    p_goal_type: goalType,
    p_response_patterns: responsePatterns,
  })
}

/**
 * Get learned approach for a goal type
 */
export async function getLearnedApproach(
  userId: string,
  goalType: string
): Promise<{
  recommendedApproach?: string
  avoidApproaches?: string[]
  preferredTiming?: string
}> {
  const memory = await getExecutionMemory(userId, goalType)

  // Analyze what worked vs what failed
  const workedApproaches = Object.values(memory.whatWorked)
    .map((w: any) => w.approach)
    .filter(Boolean)
  
  const failedApproaches = Object.values(memory.whatFailed)
    .map((f: any) => f.approach)
    .filter(Boolean)

  // Most common successful approach
  const approachCounts: Record<string, number> = {}
  workedApproaches.forEach((approach: string) => {
    approachCounts[approach] = (approachCounts[approach] || 0) + 1
  })
  const recommendedApproach = Object.entries(approachCounts)
    .sort(([, a], [, b]) => b - a)[0]?.[0]

  return {
    recommendedApproach,
    avoidApproaches: [...new Set(failedApproaches)],
    preferredTiming: memory.userPreferences.timing,
  }
}
