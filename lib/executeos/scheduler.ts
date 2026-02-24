/**
 * PHASE 3: Scheduler Engine
 * 
 * Manages:
 * - Recurring responsibilities
 * - Monitors (poll events, check KPIs)
 * - Time windows (quiet hours)
 * - Escalation windows
 * - Respects STOP ALL
 */

import { createClient } from '@/lib/supabase/server'
import { executeGoal } from './engine'
import { handleStopAll } from './chaos-hardening'

export interface ScheduleConfig {
  quietHours?: {
    start: string // "22:00" (24-hour format)
    end: string // "08:00"
    timezone?: string // "America/New_York"
  }
  escalationWindow?: number // Minutes to wait before escalating
  maxConcurrentPerUser?: number // Max concurrent scheduled jobs per user
}

/**
 * Process recurring responsibilities
 * Respects STOP ALL - cancels jobs and prevents rescheduling
 */
export async function processRecurringResponsibilities(
  config?: ScheduleConfig
): Promise<{
  processed: number
  skipped: number
  errors: number
  results: Array<{ responsibilityId: string; success: boolean; error?: string }>
}> {
  const supabase = await createClient()
  const now = new Date()
  
  // Check quiet hours
  if (config?.quietHours && isQuietHours(now, config.quietHours)) {
    return {
      processed: 0,
      skipped: 0,
      errors: 0,
      results: [],
    }
  }
  
  // Get responsibilities that need to run
  const { data: responsibilities, error } = await supabase
    .from('responsibilities')
    .select('id, user_id, outcome, cadence, next_run_at, paused_at, state')
    .in('cadence', ['daily', 'weekly', 'monthly', 'forever'])
    .lte('next_run_at', now.toISOString())
    .is('paused_at', null) // Skip paused
    .neq('state', 'complete') // Skip completed
    .limit(50) // Process max 50 at a time
  
  if (error) {
    throw new Error(`Failed to fetch responsibilities: ${error.message}`)
  }
  
  if (!responsibilities || responsibilities.length === 0) {
    return {
      processed: 0,
      skipped: 0,
      errors: 0,
      results: [],
    }
  }
  
  const results: Array<{ responsibilityId: string; success: boolean; error?: string }> = []
  let processed = 0
  let skipped = 0
  let errors = 0
  
  for (const responsibility of responsibilities) {
    try {
      // Check if user has STOP ALL active
      const stopAllActive = await isStopAllActive(responsibility.user_id)
      if (stopAllActive) {
        skipped++
        results.push({
          responsibilityId: responsibility.id,
          success: false,
          error: 'STOP ALL active - skipping scheduled execution',
        })
        continue
      }
      
      // Check concurrent limit
      if (config?.maxConcurrentPerUser) {
        const concurrentCount = await getConcurrentJobCount(responsibility.user_id)
        if (concurrentCount >= config.maxConcurrentPerUser) {
          skipped++
          results.push({
            responsibilityId: responsibility.id,
            success: false,
            error: 'Concurrent job limit reached',
          })
          continue
        }
      }
      
      // Calculate next run time
      const nextRun = calculateNextRun(responsibility.cadence, now)
      
      // Update next_run_at before execution to prevent double-runs
      await supabase
        .from('responsibilities')
        .update({
          next_run_at: nextRun.toISOString(),
        })
        .eq('id', responsibility.id)
      
      // Execute responsibility (this would trigger goal execution)
      // For now, we'll create a goal from the responsibility
      const goalResult = await executeResponsibility(responsibility.id, responsibility.user_id)
      
      processed++
      results.push({
        responsibilityId: responsibility.id,
        success: goalResult.success,
        error: goalResult.error,
      })
    } catch (error: any) {
      errors++
      results.push({
        responsibilityId: responsibility.id,
        success: false,
        error: error.message,
      })
    }
  }
  
  return {
    processed,
    skipped,
    errors,
    results,
  }
}

/**
 * Check if STOP ALL is active for user
 */
async function isStopAllActive(userId: string): Promise<boolean> {
  const supabase = await createClient()
  
  // Check if user has any paused goals/responsibilities
  const { data: paused } = await supabase
    .from('goals')
    .select('id')
    .eq('user_id', userId)
    .not('paused_at', 'is', null)
    .limit(1)
  
  // Also check execution_states for running executions
  const { data: running } = await supabase
    .from('execution_states')
    .select('id')
    .eq('user_id', userId)
    .eq('status', 'running')
    .limit(1)
  
  // If user has paused goals but no running executions, STOP ALL might be active
  // For now, we'll check if there are any paused goals
  return (paused && paused.length > 0) || false
}

/**
 * Get concurrent job count for user
 */
async function getConcurrentJobCount(userId: string): Promise<number> {
  const supabase = await createClient()
  
  const { count } = await supabase
    .from('execution_jobs')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId)
    .in('status', ['pending', 'active', 'retrying'])
  
  return count || 0
}

/**
 * Calculate next run time based on cadence
 */
function calculateNextRun(cadence: string, from: Date): Date {
  const next = new Date(from)
  
  switch (cadence) {
    case 'daily':
      next.setDate(next.getDate() + 1)
      break
    case 'weekly':
      next.setDate(next.getDate() + 7)
      break
    case 'monthly':
      next.setMonth(next.getMonth() + 1)
      break
    case 'forever':
      // For forever, set next run immediately after completion (1 minute)
      next.setMinutes(next.getMinutes() + 1)
      break
    default:
      next.setDate(next.getDate() + 1) // Default to daily
  }
  
  return next
}

/**
 * Check if current time is in quiet hours
 */
function isQuietHours(now: Date, quietHours: { start: string; end: string; timezone?: string }): boolean {
  const hour = now.getHours()
  const minute = now.getMinutes()
  const currentTime = hour * 60 + minute
  
  const [startHour, startMinute] = quietHours.start.split(':').map(Number)
  const [endHour, endMinute] = quietHours.end.split(':').map(Number)
  const startTime = startHour * 60 + startMinute
  const endTime = endHour * 60 + endMinute
  
  // Handle quiet hours that span midnight (e.g., 22:00 to 08:00)
  if (startTime > endTime) {
    return currentTime >= startTime || currentTime < endTime
  } else {
    return currentTime >= startTime && currentTime < endTime
  }
}

/**
 * Execute a responsibility (creates goal and executes)
 */
async function executeResponsibility(
  responsibilityId: string,
  userId: string
): Promise<{ success: boolean; error?: string; runId?: string }> {
  try {
    const supabase = await createClient()
    
    // Get responsibility details
    const { data: responsibility } = await supabase
      .from('responsibilities')
      .select('outcome, domain, strategy_json')
      .eq('id', responsibilityId)
      .single()
    
    if (!responsibility) {
      return { success: false, error: 'Responsibility not found' }
    }
    
    // Create goal from responsibility
    const goalType = 'CUSTOM_EXECUTION'
    const input = {
      intentText: responsibility.outcome,
      recurrence: 'once', // This execution is one-off, recurrence is handled by scheduler
    }
    
    const result = await executeGoal(userId, goalType, input)
    
    return {
      success: result.success,
      error: result.error,
      runId: result.runId,
    }
  } catch (error: any) {
    return {
      success: false,
      error: error.message,
    }
  }
}

/**
 * Cancel all scheduled jobs for user (STOP ALL)
 */
export async function cancelScheduledJobs(userId: string): Promise<number> {
  const supabase = await createClient()
  
  // Cancel pending/active jobs
  const { data: jobs } = await supabase
    .from('execution_jobs')
    .update({
      status: 'cancelled',
      completed_at: new Date().toISOString(),
    })
    .eq('user_id', userId)
    .in('status', ['pending', 'active', 'retrying'])
    .select('id')
  
  // Pause all recurring responsibilities
  await supabase
    .from('responsibilities')
    .update({
      paused_at: new Date().toISOString(),
    })
    .eq('user_id', userId)
    .in('cadence', ['daily', 'weekly', 'monthly', 'forever'])
    .is('paused_at', null)
  
  return jobs?.length || 0
}

/**
 * Resume scheduled jobs for user
 */
export async function resumeScheduledJobs(userId: string): Promise<void> {
  const supabase = await createClient()
  
  // Resume paused responsibilities
  await supabase
    .from('responsibilities')
    .update({
      paused_at: null,
    })
    .eq('user_id', userId)
    .not('paused_at', 'is', null)
}

/**
 * Check monitors (poll events, check KPIs)
 */
export async function checkMonitors(): Promise<{
  checked: number
  triggered: number
  results: Array<{ monitorId: string; triggered: boolean; action?: string }>
}> {
  const supabase = await createClient()
  
  // Get active monitors
  const { data: monitors } = await supabase
    .from('responsibility_monitors')
    .select('*')
    .eq('active', true)
    .lte('next_check_at', new Date().toISOString())
  
  if (!monitors || monitors.length === 0) {
    return {
      checked: 0,
      triggered: 0,
      results: [],
    }
  }
  
  const results: Array<{ monitorId: string; triggered: boolean; action?: string }> = []
  let triggered = 0
  
  for (const monitor of monitors) {
    try {
      const triggeredResult = await checkMonitor(monitor)
      
      if (triggeredResult.triggered) {
        triggered++
        // Trigger escalation or action
        if (triggeredResult.action) {
          await triggerEscalation(monitor.responsibility_id, triggeredResult.action)
        }
      }
      
      // Update next check time
      const nextCheck = new Date()
      nextCheck.setMinutes(nextCheck.getMinutes() + (monitor.check_interval_minutes || 60))
      
      await supabase
        .from('responsibility_monitors')
        .update({
          next_check_at: nextCheck.toISOString(),
          last_checked_at: new Date().toISOString(),
        })
        .eq('id', monitor.id)
      
      results.push({
        monitorId: monitor.id,
        triggered: triggeredResult.triggered,
        action: triggeredResult.action,
      })
    } catch (error: any) {
      console.error(`Monitor check failed for ${monitor.id}:`, error)
    }
  }
  
  return {
    checked: monitors.length,
    triggered,
    results,
  }
}

/**
 * Check a single monitor
 */
async function checkMonitor(monitor: any): Promise<{ triggered: boolean; action?: string }> {
  // This would check the monitor condition (e.g., KPI threshold, event count)
  // For now, return not triggered
  return { triggered: false }
}

/**
 * Trigger escalation
 */
async function triggerEscalation(responsibilityId: string, action: string): Promise<void> {
  // This would trigger escalation actions (notify user, adjust strategy, etc.)
  console.log(`Escalation triggered for responsibility ${responsibilityId}: ${action}`)
}
