/**
 * V12.5 — Streak Engine (solo psychology)
 * Tracks consecutive days with ≥1 successful execution, weekly tasks, drifts prevented.
 * No PII. No org ids in public response.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { createServiceClient } from '@/lib/supabase/service'

export interface StreakResponseV12_5 {
  current_streak_days: number
  tasks_completed_this_week: number
  drifts_prevented_this_week: number
}

function getWeekStart(d: Date): Date {
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  const day = x.getDay()
  const diff = day === 0 ? 6 : day - 1
  x.setDate(x.getDate() - diff)
  return x
}

/**
 * Get streak data for org. Response is safe to expose (no org_id, no PII).
 */
export async function getStreakDataV12_5(
  organizationId: string
): Promise<StreakResponseV12_5> {
  const service = createServiceClient()
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const weekStart = getWeekStart(today)
  const weekEnd = new Date(weekStart)
  weekEnd.setDate(weekEnd.getDate() + 7)

  let current_streak_days = 0
  for (let i = 0; i < 365; i++) {
    const dayStart = new Date(today)
    dayStart.setDate(dayStart.getDate() - i)
    const dayEnd = new Date(dayStart)
    dayEnd.setDate(dayEnd.getDate() + 1)

    let count = 0
    try {
      const result = await service
        .from('execution_events')
        .select('id', { count: 'exact', head: true })
        .eq('organization_id', organizationId)
        .in('status', ['completed', 'succeeded'])
        .gte('created_at', dayStart.toISOString())
        .lt('created_at', dayEnd.toISOString())
      count = result.count ?? 0
    } catch {
      count = 0
    }

    if ((count ?? 0) >= 1) {
      current_streak_days++
    } else {
      break
    }
  }

  let tasksCompleted = 0
  try {
    const result = await service
      .from('execution_events')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .in('status', ['completed', 'succeeded'])
      .gte('created_at', weekStart.toISOString())
      .lt('created_at', weekEnd.toISOString())
    tasksCompleted = result.count ?? 0
  } catch {
    tasksCompleted = 0
  }

  let driftsPrevented = 0
  try {
    const result = await service
      .from('execution_events')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .like('explanation->>reason', '%drift%')
      .gte('created_at', weekStart.toISOString())
      .lt('created_at', weekEnd.toISOString())
    driftsPrevented = result.count ?? 0
  } catch {
    driftsPrevented = 0
  }

  return {
    current_streak_days,
    tasks_completed_this_week: tasksCompleted ?? 0,
    drifts_prevented_this_week: driftsPrevented ?? 0,
  }
}
