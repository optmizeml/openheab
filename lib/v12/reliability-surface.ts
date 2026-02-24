/**
 * V12 — Silent Reliability Edge
 * Subtle feed events when reliability improves
 * Rate-limited to avoid overwhelming solo users
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { createServiceClient } from '@/lib/supabase/service'

const RATE_LIMIT_HOURS = 24

/**
 * Record reliability improvement event
 */
export async function recordReliabilityImprovement(
  supabase: SupabaseClient,
  organizationId: string,
  subjectHash: string,
  reason: 'drift_prevented' | 'anomaly_resolved' | 'fragility_decreased'
): Promise<void> {
  const service = createServiceClient()

  // Check rate limit (once per 24h per subject)
  const oneDayAgo = new Date(Date.now() - RATE_LIMIT_HOURS * 60 * 60 * 1000).toISOString()

  const { data: recentEntry } = await service
    .from('feed_entries')
    .select('id')
    .eq('organization_id', organizationId)
    .eq('subject_hash', subjectHash)
    .eq('entry_type', 'reliability_improved')
    .gte('created_at', oneDayAgo)
    .maybeSingle()

  if (recentEntry) {
    // Already recorded in last 24h, skip
    return
  }

  // Record feed entry
  try {
    await service
      .from('feed_entries')
      .insert({
        organization_id: organizationId,
        subject_hash: subjectHash,
        entry_type: 'reliability_improved',
        content: 'Process stabilized.',
        created_at: new Date().toISOString(),
      })
  } catch {
    // Ignore if table doesn't exist
  }
}

/**
 * Check if fragility decreased significantly
 */
export async function checkFragilityDecrease(
  supabase: SupabaseClient,
  organizationId: string,
  subjectHash: string,
  currentFragility: number,
  previousFragility: number
): Promise<boolean> {
  const decreaseThreshold = 0.2 // 20% decrease
  const decrease = previousFragility - currentFragility

  if (decrease >= decreaseThreshold && currentFragility < previousFragility) {
    await recordReliabilityImprovement(supabase, organizationId, subjectHash, 'fragility_decreased')
    return true
  }

  return false
}
