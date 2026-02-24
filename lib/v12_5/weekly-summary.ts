/**
 * V12.5 — Weekly Summary (optional)
 * Generate: tasks completed, systems stabilized, new automations learned, proof links.
 * Never: plan.steps, org ids, internal identifiers.
 */

import { createHash } from 'crypto'
import { createServiceClient } from '@/lib/supabase/service'

function hashOrgId(orgId: string): string {
  return createHash('sha256').update(orgId).digest('hex').slice(0, 16)
}

export interface WeeklySummaryV12_5 {
  tasks_completed: number
  systems_stabilized: string[]
  new_automations_learned: number
  proof_links_generated: number
}

/**
 * Build weekly summary payload for an org. No PII, no plan, no internal IDs in result.
 */
export async function generateWeeklySummaryV12_5(
  organizationId: string,
  weekStart: Date
): Promise<WeeklySummaryV12_5> {
  const service = createServiceClient()
  const weekEnd = new Date(weekStart)
  weekEnd.setDate(weekEnd.getDate() + 7)
  const since = weekStart.toISOString()
  const until = weekEnd.toISOString()

  let tasksCompleted = 0
  try {
    const res = await service
      .from('execution_events')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .in('status', ['completed', 'succeeded'])
      .gte('created_at', since)
      .lt('created_at', until)
    tasksCompleted = res.count ?? 0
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
      .lt('created_at', until)
    events = res.data
  } catch {
    events = []
  }

  const familySet = new Set<string>()
  for (const e of events ?? []) {
    const f = (e as { action_family?: string }).action_family
    if (f) familySet.add(f)
  }
  const systems_stabilized = Array.from(familySet)

  let authorityNew = 0
  try {
    const res = await service
      .from('authority_magic_shown')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .gte('created_at', since)
      .lt('created_at', until)
    authorityNew = res.count ?? 0
  } catch {
    // use 0
  }

  const orgIdHash = hashOrgId(organizationId)
  let proofLinks = 0
  try {
    const res = await service
      .from('growth_events')
      .select('id', { count: 'exact', head: true })
      .eq('org_id_hash', orgIdHash)
      .eq('event_type', 'share_copied')
      .gte('created_at', since)
      .lt('created_at', until)
    proofLinks = res.count ?? 0
  } catch {
    // use 0
  }

  return {
    tasks_completed: tasksCompleted,
    systems_stabilized,
    new_automations_learned: authorityNew,
    proof_links_generated: proofLinks,
  }
}
