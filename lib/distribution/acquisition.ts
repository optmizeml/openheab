/**
 * PHASE 7: Silent Growth Metrics
 * 
 * Track acquisition sources:
 * - acquiredFromOutcome
 * - acquiredFromShare
 * - acquiredFromProblemSearch
 * 
 * Internal only - no referral dashboards for users
 */

import { createClient } from '@/lib/supabase/server'

export type AcquisitionSource = 'outcome' | 'share' | 'problem_search' | 'direct' | 'other'

/**
 * Track user acquisition
 */
export async function trackAcquisition(
  userId: string,
  source: AcquisitionSource,
  incidentPageId?: string,
  referrerUrl?: string,
  metadata?: Record<string, unknown>
): Promise<void> {
  const supabase = await createClient()
  
  await supabase
    .from('acquisition_tracking')
    .insert({
      user_id: userId,
      acquisition_source: source,
      incident_page_id: incidentPageId || null,
      referrer_url: referrerUrl || null,
      metadata: metadata || {},
    })
  
  // If from incident page, increment acquired_users
  if (incidentPageId) {
    const { data: incident } = await supabase
      .from('incident_pages')
      .select('acquired_users')
      .eq('id', incidentPageId)
      .single()
    
    if (incident) {
      await supabase
        .from('incident_pages')
        .update({ acquired_users: (incident.acquired_users || 0) + 1 })
        .eq('id', incidentPageId)
    }
  }
}

/**
 * Get acquisition stats (internal only)
 */
export async function getAcquisitionStats(): Promise<{
  bySource: Record<AcquisitionSource, number>
  total: number
}> {
  const supabase = await createClient()
  
  const { data } = await supabase
    .from('acquisition_tracking')
    .select('acquisition_source')
  
  const bySource: Record<AcquisitionSource, number> = {
    outcome: 0,
    share: 0,
    problem_search: 0,
    direct: 0,
    other: 0,
  }
  
  if (data) {
    for (const record of data) {
      const source = record.acquisition_source as AcquisitionSource
      if (bySource[source] !== undefined) {
        bySource[source]++
      }
    }
  }
  
  return {
    bySource,
    total: Object.values(bySource).reduce((sum, count) => sum + count, 0),
  }
}
