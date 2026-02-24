/**
 * V12.5 — Pro Conversion Triggers
 * Soft upgrade prompts only when: 3+ authority compressions, 10+ tasks in 7 days, 2+ life areas active, 1+ shadow divergence blocked expansion.
 * Never blocks verification or clearing.
 */

import { createServiceClient } from '@/lib/supabase/service'
import { shouldBlockExpansionDueToShadow } from '@/lib/v12_4/shadow-routing'

export interface ProConversionCheck {
  shouldShow: boolean
  copy: string
  reasons: string[]
}

const PRO_COPY = "You're using this heavily. Pro removes limits."

const WINDOW_DAYS = 7

/**
 * Check if Pro conversion prompt should be shown. Never blocks execution.
 */
export async function shouldShowProPrompt(organizationId: string): Promise<ProConversionCheck> {
  const service = createServiceClient()
  const since = new Date(Date.now() - WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString()
  const reasons: string[] = []

  let authorityCompressions = 0
  try {
    const result = await service
      .from('authority_magic_shown')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .gte('created_at', since)
    authorityCompressions = result.count ?? 0
  } catch {
    authorityCompressions = 0
  }

  if ((authorityCompressions ?? 0) >= 3) {
    reasons.push('3+ authority compressions')
  }

  let tasksCompleted: number | null = 0
  try {
    const { count } = await service
      .from('execution_events')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .in('status', ['completed', 'succeeded'])
      .gte('created_at', since)
    tasksCompleted = count
  } catch {
    tasksCompleted = 0
  }

  if ((tasksCompleted ?? 0) >= 10) {
    reasons.push('10+ tasks in 7 days')
  }

  let events: unknown[] | null = []
  try {
    const result = await service
      .from('execution_events')
      .select('action_family')
      .eq('organization_id', organizationId)
      .in('status', ['completed', 'succeeded'])
      .gte('created_at', since)
    events = result.data
  } catch {
    events = []
  }

  const lifeAreas = new Set<string>()
  for (const e of events ?? []) {
    const f = (e as { action_family?: string }).action_family
    if (f && f !== 'unknown') lifeAreas.add(f)
  }

  if (lifeAreas.size >= 2) {
    reasons.push('2+ life areas active')
  }

  if (shouldBlockExpansionDueToShadow()) {
    reasons.push('shadow divergence blocked expansion')
  }

  const shouldShow = reasons.length >= 1

  return {
    shouldShow,
    copy: PRO_COPY,
    reasons,
  }
}
