/**
 * V10 — Solo Retention Engine
 * Weekly summary improvements and streak tracking
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { createServiceClient } from '@/lib/supabase/service'

export interface RetentionSummary {
  tasksHandled: number
  issuesPrevented: number
  tasksNowAutomatic: number
  copy: {
    tasksHandled: string
    issuesPrevented: string
    tasksAutomatic: string
  }
}

/**
 * Get improved weekly summary copy
 */
export async function getRetentionSummary(
  supabase: SupabaseClient,
  organizationId: string,
  weekStart: Date
): Promise<RetentionSummary> {
  const service = createServiceClient()
  const weekEnd = new Date(weekStart)
  weekEnd.setDate(weekEnd.getDate() + 7)
  
  // Get tasks completed
  const { count: tasksCount } = await service
    .from('execution_events')
    .select('id', { count: 'exact', head: true })
    .eq('organization_id', organizationId)
    .eq('status', 'completed')
    .gte('created_at', weekStart.toISOString())
    .lt('created_at', weekEnd.toISOString())
  
  // Get drifts prevented (from weekly summaries if available)
  const { data: weeklySummary } = await service
    .from('org_weekly_summaries')
    .select('drifts_prevented, authority_upgrades')
    .eq('organization_id', organizationId)
    .eq('week_start_date', weekStart.toISOString().split('T')[0])
    .maybeSingle()
  
  const tasksHandled = tasksCount ?? 0
  const issuesPrevented = weeklySummary?.drifts_prevented ?? 0
  const tasksNowAutomatic = weeklySummary?.authority_upgrades ?? 0
  
  return {
    tasksHandled,
    issuesPrevented,
    tasksNowAutomatic,
    copy: {
      tasksHandled: `You didn't have to touch ${tasksHandled} ${tasksHandled === 1 ? 'thing' : 'things'}.`,
      issuesPrevented: issuesPrevented > 0
        ? `${issuesPrevented} ${issuesPrevented === 1 ? 'issue' : 'issues'} fixed before ${issuesPrevented === 1 ? 'it' : 'they'} escalated.`
        : '',
      tasksAutomatic: tasksNowAutomatic > 0
        ? `${tasksNowAutomatic} ${tasksNowAutomatic === 1 ? 'task' : 'tasks'} now automatic.`
        : '',
    },
  }
}

export interface StreakData {
  consecutive_days_with_activity: number
  consecutive_weeks_with_auto_execution: number
}

/**
 * Get streak data
 */
export async function getStreakData(
  supabase: SupabaseClient,
  organizationId: string
): Promise<StreakData> {
  const service = createServiceClient()
  
  // Calculate consecutive days with activity
  let consecutiveDays = 0
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  
  for (let i = 0; i < 30; i++) {
    const checkDate = new Date(today)
    checkDate.setDate(checkDate.getDate() - i)
    const nextDay = new Date(checkDate)
    nextDay.setDate(nextDay.getDate() + 1)
    
    const { count } = await service
      .from('execution_events')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .gte('created_at', checkDate.toISOString())
      .lt('created_at', nextDay.toISOString())
    
    if ((count ?? 0) > 0) {
      consecutiveDays++
    } else {
      break
    }
  }
  
  // Calculate consecutive weeks with auto execution
  let consecutiveWeeks = 0
  const weekStart = new Date(today)
  weekStart.setDate(weekStart.getDate() - weekStart.getDay()) // Monday
  
  for (let i = 0; i < 12; i++) {
    const checkWeekStart = new Date(weekStart)
    checkWeekStart.setDate(checkWeekStart.getDate() - i * 7)
    const checkWeekEnd = new Date(checkWeekStart)
    checkWeekEnd.setDate(checkWeekEnd.getDate() + 7)
    
    // Check for authority upgrades (auto execution)
    const { count } = await service
      .from('org_weekly_summaries')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .eq('week_start_date', checkWeekStart.toISOString().split('T')[0])
      .gt('authority_upgrades', 0)
    
    if ((count ?? 0) > 0) {
      consecutiveWeeks++
    } else {
      break
    }
  }
  
  return {
    consecutive_days_with_activity: consecutiveDays,
    consecutive_weeks_with_auto_execution: consecutiveWeeks,
  }
}
