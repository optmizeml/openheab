/**
 * V8 — Retention Engine
 * Weekly stability summary computation
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { createServiceClient } from '@/lib/supabase/service'

/**
 * Compute weekly summary for organization
 */
export async function computeWeeklySummary(
  supabase: SupabaseClient,
  organizationId: string,
  weekStartDate: Date
): Promise<{
  tasks_completed: number
  drifts_prevented: number
  stability_percent: number
  authority_upgrades: number
}> {
  const service = createServiceClient()
  const weekEnd = new Date(weekStartDate)
  weekEnd.setDate(weekEnd.getDate() + 7)
  
  // Get tasks completed
  const { count: tasksCompleted } = await service
    .from('execution_events')
    .select('id', { count: 'exact', head: true })
    .eq('organization_id', organizationId)
    .eq('status', 'completed')
    .gte('created_at', weekStartDate.toISOString())
    .lt('created_at', weekEnd.toISOString())
  
  // Get drifts prevented
  const { count: driftsPrevented } = await service
    .from('execution_events')
    .select('id', { count: 'exact', head: true })
    .eq('organization_id', organizationId)
    .eq('kind', 'drift')
    .eq('status', 'resolved')
    .gte('created_at', weekStartDate.toISOString())
    .lt('created_at', weekEnd.toISOString())
  
  // Calculate stability (simplified)
  const { data: allEvents } = await service
    .from('execution_events')
    .select('status')
    .eq('organization_id', organizationId)
    .gte('created_at', weekStartDate.toISOString())
    .lt('created_at', weekEnd.toISOString())
  
  const totalEvents = allEvents?.length || 1
  const successfulEvents = allEvents?.filter((e: any) => e.status === 'completed').length || 0
  const stabilityPercent = (successfulEvents / totalEvents) * 100
  
  // Get authority upgrades
  const { count: authorityUpgrades } = await service
    .from('authority_magic_shown')
    .select('id', { count: 'exact', head: true })
    .eq('organization_id', organizationId)
    .gte('created_at', weekStartDate.toISOString())
    .lt('created_at', weekEnd.toISOString())
  
  return {
    tasks_completed: tasksCompleted ?? 0,
    drifts_prevented: driftsPrevented ?? 0,
    stability_percent: Math.round(stabilityPercent * 100) / 100,
    authority_upgrades: authorityUpgrades ?? 0,
  }
}

/**
 * Store weekly summary
 */
export async function storeWeeklySummary(
  supabase: SupabaseClient,
  organizationId: string,
  weekStartDate: Date,
  summary: {
    tasks_completed: number
    drifts_prevented: number
    stability_percent: number
    authority_upgrades: number
  }
): Promise<void> {
  const service = createServiceClient()
  
  try {
    await service
      .from('org_weekly_summaries')
      .upsert(
        {
          organization_id: organizationId,
          week_start_date: weekStartDate.toISOString().split('T')[0],
          tasks_completed: summary.tasks_completed,
          drifts_prevented: summary.drifts_prevented,
          stability_percent: summary.stability_percent,
          authority_upgrades: summary.authority_upgrades,
        },
        { onConflict: 'organization_id,week_start_date' }
      )
  } catch {
    // Best-effort; ignore
  }
}
