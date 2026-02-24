/**
 * Outcome Memory System
 * Phase 4: Learn from successful and failed executions to improve future runs
 */

import { createServiceClient } from '@/lib/supabase/service'

export interface OutcomeMemory {
  what_worked: {
    subjectLines?: string[]
    sendTimes?: string[] // ISO timestamps
    messageTemplates?: string[]
    strategies?: string[]
    [key: string]: any
  }
  what_failed: {
    subjectLines?: string[]
    reasons?: string[]
    [key: string]: any
  }
  user_preferences: {
    preferredSendTimes?: string[]
    preferredTone?: string
    [key: string]: any
  }
  response_patterns: {
    positiveKeywords?: string[]
    negativeKeywords?: string[]
    averageResponseTime?: number // in hours
    [key: string]: any
  }
}

/**
 * Record a successful outcome
 */
export async function recordSuccess(
  userId: string,
  goalType: string,
  successData: {
    subjectLine?: string
    sendTime?: string
    messageTemplate?: string
    strategy?: string
    responseTime?: number
    [key: string]: any
  }
): Promise<void> {
  const supabase = createServiceClient()

  // Get current memory
  const memory = await getMemory(userId, goalType)

  // Update what_worked
  const what_worked = { ...memory.what_worked }
  
  if (successData.subjectLine) {
    what_worked.subjectLines = [...(what_worked.subjectLines || []), successData.subjectLine]
      .slice(-20) // Keep last 20 successful subject lines
  }
  
  if (successData.sendTime) {
    what_worked.sendTimes = [...(what_worked.sendTimes || []), successData.sendTime]
      .slice(-50) // Keep last 50 successful send times
  }
  
  if (successData.messageTemplate) {
    what_worked.messageTemplates = [...(what_worked.messageTemplates || []), successData.messageTemplate]
      .slice(-10) // Keep last 10 successful templates
  }
  
  if (successData.strategy) {
    what_worked.strategies = [...(what_worked.strategies || []), successData.strategy]
      .slice(-10)
  }

  // Update response patterns
  const response_patterns = { ...memory.response_patterns }
  if (successData.responseTime) {
    const responseTimes = [...(response_patterns.responseTimes || []), successData.responseTime]
    response_patterns.averageResponseTime = responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length
    response_patterns.responseTimes = responseTimes.slice(-100) // Keep last 100
  }

  // Update memory via RPC
  await supabase.rpc('update_execution_memory', {
    p_user_id: userId,
    p_goal_type: goalType,
    p_what_worked: what_worked,
    p_response_patterns: response_patterns,
  })
}

/**
 * Record a failed outcome
 */
export async function recordFailure(
  userId: string,
  goalType: string,
  failureData: {
    subjectLine?: string
    reason?: string
    error?: string
    [key: string]: any
  }
): Promise<void> {
  const supabase = createServiceClient()

  // Get current memory
  const memory = await getMemory(userId, goalType)

  // Update what_failed
  const what_failed = { ...memory.what_failed }
  
  if (failureData.subjectLine) {
    what_failed.subjectLines = [...(what_failed.subjectLines || []), failureData.subjectLine]
      .slice(-20) // Keep last 20 failed subject lines
  }
  
  if (failureData.reason || failureData.error) {
    const reason = failureData.reason || failureData.error || ''
    what_failed.reasons = [...(what_failed.reasons || []), reason]
      .slice(-50) // Keep last 50 failure reasons
  }

  // Update memory via RPC
  await supabase.rpc('update_execution_memory', {
    p_user_id: userId,
    p_goal_type: goalType,
    p_what_failed: what_failed,
  })
}

/**
 * Get execution memory for a user and goal type
 */
export async function getMemory(
  userId: string,
  goalType: string
): Promise<OutcomeMemory> {
  const supabase = createServiceClient()

  const { data, error } = await supabase.rpc('get_execution_memory', {
    p_user_id: userId,
    p_goal_type: goalType,
  })

  if (error || !data || data.length === 0) {
    // Return empty memory if none exists
    return {
      what_worked: {},
      what_failed: {},
      user_preferences: {},
      response_patterns: {},
    }
  }

  return {
    what_worked: data[0].what_worked || {},
    what_failed: data[0].what_failed || {},
    user_preferences: data[0].user_preferences || {},
    response_patterns: data[0].response_patterns || {},
  }
}

/**
 * Apply memory to improve execution
 * Returns suggestions based on what worked before
 */
export async function applyMemory(
  userId: string,
  goalType: string,
  context: 'email' | 'timing' | 'strategy' | 'all' = 'all'
): Promise<{
  suggestedSubjectLines?: string[]
  suggestedSendTimes?: string[]
  suggestedStrategies?: string[]
  avoidSubjectLines?: string[]
  [key: string]: any
}> {
  const memory = await getMemory(userId, goalType)

  const suggestions: any = {}

  if (context === 'email' || context === 'all') {
    // Suggest successful subject lines
    if (memory.what_worked.subjectLines && memory.what_worked.subjectLines.length > 0) {
      suggestions.suggestedSubjectLines = memory.what_worked.subjectLines.slice(-5) // Last 5 successful
    }
    
    // Avoid failed subject lines
    if (memory.what_failed.subjectLines && memory.what_failed.subjectLines.length > 0) {
      suggestions.avoidSubjectLines = memory.what_failed.subjectLines.slice(-5)
    }
  }

  if (context === 'timing' || context === 'all') {
    // Suggest send times based on successful times
    if (memory.what_worked.sendTimes && memory.what_worked.sendTimes.length > 0) {
      // Analyze send times to find patterns (e.g., most successful at 9am)
      const hourCounts: Record<number, number> = {}
      for (const timeStr of memory.what_worked.sendTimes) {
        const hour = new Date(timeStr).getHours()
        hourCounts[hour] = (hourCounts[hour] || 0) + 1
      }
      
      // Get top 3 hours
      const topHours = Object.entries(hourCounts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([hour]) => parseInt(hour))
      
      if (topHours.length > 0) {
        suggestions.suggestedSendTimes = topHours.map(hour => `${hour}:00`)
      }
    }
  }

  if (context === 'strategy' || context === 'all') {
    // Suggest successful strategies
    if (memory.what_worked.strategies && memory.what_worked.strategies.length > 0) {
      suggestions.suggestedStrategies = memory.what_worked.strategies.slice(-3) // Last 3 successful
    }
  }

  return suggestions
}

/**
 * Record user preference
 */
export async function recordPreference(
  userId: string,
  goalType: string,
  preference: {
    preferredSendTimes?: string[]
    preferredTone?: string
    [key: string]: any
  }
): Promise<void> {
  const supabase = createServiceClient()

  // Get current memory
  const memory = await getMemory(userId, goalType)

  // Update user preferences
  const user_preferences = {
    ...memory.user_preferences,
    ...preference,
  }

  // Update memory via RPC
  await supabase.rpc('update_execution_memory', {
    p_user_id: userId,
    p_goal_type: goalType,
    p_user_preferences: user_preferences,
  })
}
