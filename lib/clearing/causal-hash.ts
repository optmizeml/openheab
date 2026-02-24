/**
 * ExecutionOS v2 — Causal Chain Hash. Deterministic hash of causal chain structure.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { computeCausalChainHash } from '@/lib/policy/outcome-policy'

/**
 * Get causal chain hash for an execution event.
 * Returns empty string if no chain.
 */
export async function getCausalChainHash(
  supabase: SupabaseClient,
  executionEventId: string
): Promise<string> {
  // Get invalidated link IDs
  const { data: invalidated } = await supabase.from('causal_link_invalidations').select('link_id')
  const invalidSet = new Set((invalidated ?? []).map((r: { link_id: number }) => r.link_id))

  // Get link IDs from database
  const { data: upstreamLinks } = await supabase
    .from('causal_links')
    .select('id')
    .eq('effect_event_id', executionEventId)
  const { data: downstreamLinks } = await supabase
    .from('causal_links')
    .select('id')
    .eq('cause_event_id', executionEventId)

  const linkIds: number[] = []
  if (upstreamLinks) {
    for (const link of upstreamLinks as Array<{ id: number }>) {
      if (link.id && !invalidSet.has(link.id)) linkIds.push(link.id)
    }
  }
  if (downstreamLinks) {
    for (const link of downstreamLinks as Array<{ id: number }>) {
      if (link.id && !invalidSet.has(link.id)) linkIds.push(link.id)
    }
  }

  if (linkIds.length === 0) return ''

  return computeCausalChainHash(linkIds)
}
