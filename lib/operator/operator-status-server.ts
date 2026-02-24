/**
 * ExecutionOS v3.1 — Server-side operator status. Same shape as API. No PII.
 */

import { createServiceClient } from '@/lib/supabase/service'
import { computeIntentState } from '@/lib/operator/operator-state'
import type { OperatorIntentStatus } from '@/lib/operator/operator-state'

export async function getOperatorStatusForOrg(
  organizationId: string
): Promise<OperatorIntentStatus[]> {
  const service = createServiceClient()
  const { data: intents } = await service
    .from('intents')
    .select('id, organization_id, subject_hash, subject_type, subject_fingerprint, active, authority_granted')
    .eq('organization_id', organizationId)
    .or('active.eq.true,authority_granted.eq.true')
    .order('updated_at', { ascending: false })
    .limit(50)

  if (!intents?.length) return []

  const intentList = intents as Array<{
    id: string
    organization_id: string
    subject_hash: string
    subject_type: string
    subject_fingerprint?: string
    active: boolean
    authority_granted: boolean
  }>

  const { data: bindings } = await service
    .from('intent_life_area')
    .select('intent_id, life_areas(name)')
    .in('intent_id', intentList.map((i) => i.id))
  const lifeAreaByIntent = new Map<string, string>()
  for (const b of bindings ?? []) {
    const row = b as unknown as { intent_id: string; life_areas: { name: string } | { name: string }[] | null }
    const la = Array.isArray(row.life_areas) ? row.life_areas[0] : row.life_areas
    if (la?.name) lifeAreaByIntent.set(row.intent_id, la.name)
  }

  const statuses = await Promise.all(
    intentList.map(async (intent) => {
      let lastFeedSummary: string | null = null
      const { data: lastFeed } = await service
        .from('execution_feed_events')
        .select('human_summary')
        .eq('organization_id', organizationId)
        .eq('subject_type', intent.subject_type)
        .eq('subject_fingerprint', intent.subject_fingerprint ?? '')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()
      if (lastFeed?.human_summary) lastFeedSummary = lastFeed.human_summary as string

      const { count: interruptionsCount } = await service
        .from('execution_feed_events')
        .select('id', { count: 'exact', head: true })
        .eq('organization_id', organizationId)
        .eq('subject_type', intent.subject_type)
        .eq('subject_fingerprint', intent.subject_fingerprint ?? '')
        .eq('status', 'blocked')
        .gte('created_at', new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString())

      return computeIntentState(service, intent, {
        lastFeedSummary,
        interruptionsCount: interruptionsCount ?? 0,
        lifeAreaName: lifeAreaByIntent.get(intent.id) ?? null,
      })
    })
  )

  return statuses
}
