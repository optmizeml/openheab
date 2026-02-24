/**
 * V12.5 — Pro conversion triggers
 * Soft upgrade prompts only when: 3+ authority compressions, 10+ tasks in 7 days,
 * 2+ life areas active, 1+ shadow divergence blocked expansion.
 * Never blocks verification or clearing.
 */

import { createServiceClient } from '@/lib/supabase/service'
import { shouldBlockExpansionDueToShadow } from '@/lib/v12_4/shadow-routing'

export const PRO_PROMPT_COPY = "You're using this heavily. Pro removes limits."

const AUTHORITY_THRESHOLD = 3
const TASKS_7D_THRESHOLD = 10
const LIFE_AREAS_THRESHOLD = 2
const WINDOW_DAYS = 7

export interface ProTriggerResult {
  show: boolean
  copy: string
  reason?: string
}

/**
 * Should we show the soft Pro upgrade prompt? Does not block verification or clearing.
 */
export async function shouldShowProPrompt(organizationId: string): Promise<ProTriggerResult> {
  const service = createServiceClient()
  const since = new Date(Date.now() - WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString()

  let authorityCount = 0
  try {
    const res = await service
      .from('authority_magic_shown')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .gte('created_at', since)
    authorityCount = res.count ?? 0
  } catch {
    // use 0
  }

  let tasksCount = 0
  try {
    const res = await service
      .from('execution_events')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .in('status', ['completed', 'succeeded'])
      .gte('created_at', since)
    tasksCount = res.count ?? 0
  } catch {
    // use 0
  }

  let events: unknown[] | null = null
  try {
    const res = await service
      .from('execution_events')
      .select('action_family')
      .eq('organization_id', organizationId)
      .in('status', ['completed', 'succeeded'])
      .gte('created_at', since)
    events = res.data
  } catch {
    events = []
  }

  const lifeAreas = new Set<string>()
  for (const e of events ?? []) {
    const f = (e as { action_family?: string }).action_family
    if (f) lifeAreas.add(f)
  }

  const shadowBlocked = shouldBlockExpansionDueToShadow()

  const authorityOk = authorityCount >= AUTHORITY_THRESHOLD
  const tasksOk = tasksCount >= TASKS_7D_THRESHOLD
  const lifeAreasOk = lifeAreas.size >= LIFE_AREAS_THRESHOLD
  const shadowOk = shadowBlocked

  const show = authorityOk && tasksOk && lifeAreasOk && shadowOk

  return {
    show,
    copy: PRO_PROMPT_COPY,
    reason: show ? 'thresholds_met' : undefined,
  }
}
