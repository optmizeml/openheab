/**
 * Protocol Distribution Layer — Passive Cross-Org Propagation
 * Track when references are verified by different organizations.
 */

import type { SupabaseClient } from '@supabase/supabase-js'

export interface ReferenceObservation {
  observerOrgId: string
  sourceOrgId: string
  executionEventId: string
  channelType: 'web' | 'email' | 'ticket' | 'document'
}

/**
 * Record reference observation (idempotent).
 */
export async function recordReferenceObservation(
  supabase: SupabaseClient,
  observation: ReferenceObservation
): Promise<void> {
  // Check if already observed
  const { data: existing } = await supabase
    .from('reference_observations')
    .select('id, last_seen_at')
    .eq('observer_org_id', observation.observerOrgId)
    .eq('source_org_id', observation.sourceOrgId)
    .eq('execution_event_id', observation.executionEventId)
    .eq('channel_type', observation.channelType)
    .maybeSingle()

  if (existing) {
    // Update last_seen_at
    await supabase
      .from('reference_observations')
      .update({ last_seen_at: new Date().toISOString() })
      .eq('id', existing.id)
  } else {
    // Insert new observation
    await supabase.from('reference_observations').insert({
      observer_org_id: observation.observerOrgId,
      source_org_id: observation.sourceOrgId,
      execution_event_id: observation.executionEventId,
      channel_type: observation.channelType,
    })
  }
}

/**
 * Get observation count for reputation metrics.
 */
export async function getObservationCount(
  supabase: SupabaseClient,
  organizationId: string,
  windowDays: number = 30
): Promise<number> {
  const since = new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000).toISOString()
  const { count } = await supabase
    .from('reference_observations')
    .select('*', { count: 'exact', head: true })
    .eq('source_org_id', organizationId)
    .gte('last_seen_at', since)
  return count ?? 0
}
