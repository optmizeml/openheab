/**
 * V10 — Invisible Reliability Edge
 * Surface stability improvements and drift prevention subtly
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { createServiceClient } from '@/lib/supabase/service'

/**
 * Record stability improvement feed entry (once per 24h per subject)
 */
export async function recordStabilityImprovement(
  supabase: SupabaseClient,
  organizationId: string,
  subjectHash: string,
  fragilityScore: number,
  previousFragilityScore: number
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
  
  // Only record if significant improvement (20% drop)
  const improvement = previousFragilityScore - fragilityScore
  const improvementPercent = improvement / previousFragilityScore
  
  if (improvementPercent < 0.2) {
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
        content: 'Stability improved.',
        created_at: new Date().toISOString(),
      })
  } catch {
    // Ignore if table doesn't exist
  }
}

/**
 * Record drift prevention feed entry (once per 24h per subject)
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
