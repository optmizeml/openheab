/**
 * V11 — Reliability Signaling Without Noise
 * Rate-limited stability improvement and drift prevention feed
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { createServiceClient } from '@/lib/supabase/service'

const IMPROVEMENT_THRESHOLD = 0.2 // 20% drop
const RATE_LIMIT_HOURS = 24 // Max 1 feed per subject per 24h

/**
 * Record stability improvement (rate-limited)
 */
export async function recordStabilityImprovement(
  supabase: SupabaseClient,
  organizationId: string,
  subjectHash: string,
  currentFragility: number,
  previousFragility: number
): Promise<void> {
  const service = createServiceClient()

  // Check if already recorded today
  const today = new Date().toISOString().split('T')[0]
  const { data: existing } = await service
    .from('feed_entries')
    .select('id')
    .eq('organization_id', organizationId)
    .eq('subject_hash', subjectHash)
    .eq('entry_type', 'stability_improved')
    .gte('created_at', `${today}T00:00:00Z`)
    .limit(1)
    .maybeSingle()

  if (existing) {
    return // Already recorded today
  }

  // Calculate improvement
  const improvement = previousFragility - currentFragility
  const improvementPercent = improvement / previousFragility

  if (improvementPercent < IMPROVEMENT_THRESHOLD) {
    return // Not significant enough
  }

  // Record feed entry
  try {
    await service
      .from('feed_entries')
      .insert({
        organization_id: organizationId,
        subject_hash: subjectHash,
        entry_type: 'stability_improved',
        content: 'System stability improved.',
        created_at: new Date().toISOString(),
      })
  } catch {
    // Ignore if table doesn't exist
  }
}

/**
 * Record drift prevention (rate-limited)
 */
export async function recordDriftPrevention(
  supabase: SupabaseClient,
  organizationId: string,
  subjectHash: string
): Promise<void> {
  const service = createServiceClient()

  // Check if already recorded today
  const today = new Date().toISOString().split('T')[0]
  const { data: existing } = await service
    .from('feed_entries')
    .select('id')
    .eq('organization_id', organizationId)
    .eq('subject_hash', subjectHash)
    .eq('entry_type', 'drift_prevented')
    .gte('created_at', `${today}T00:00:00Z`)
    .limit(1)
    .maybeSingle()

  if (existing) {
    return // Already recorded today
  }

  // Record feed entry
  try {
    await service
      .from('feed_entries')
      .insert({
        organization_id: organizationId,
        subject_hash: subjectHash,
        entry_type: 'drift_prevented',
        content: 'Issue prevented.',
        created_at: new Date().toISOString(),
      })
  } catch {
    // Ignore if table doesn't exist
  }
}
