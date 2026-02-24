/**
 * PREVENTIVE OPERATIONS BRAIN - Narrative Change
 * 
 * PHASE 6: Change messaging from "handled" to "prevented"
 */

import { createClient } from '@/lib/supabase/server'
import { addToInitiativeFeed } from '@/lib/initiative/initiative-feed'
import type { PredictedEvent } from './predicted-event'

/**
 * Generate prevention narrative message
 */
export function generatePreventionNarrative(event: PredictedEvent): string {
  const daysUntil = Math.ceil(
    (event.expectedOccurrenceAt.getTime() - Date.now()) / (1000 * 60 * 60 * 24)
  )

  return `This would have happened ${daysUntil === 0 ? 'today' : `in ${daysUntil} day${daysUntil === 1 ? '' : 's'}`}. It won't anymore.`
}

/**
 * Add prevention to initiative feed
 */
export async function addPreventionToFeed(
  organizationId: string,
  event: PredictedEvent,
  actionType: string
): Promise<void> {
  const supabase = await createClient()

  // Get org owner/admin user IDs
  const { data: members } = await supabase
    .from('organization_members')
    .select('user_id')
    .eq('organization_id', organizationId)
    .in('role', ['owner', 'admin'])
    .limit(1)
    .single()

  if (!members) {
    return
  }

  const userId = members.user_id
  const narrative = generatePreventionNarrative(event)

  await addToInitiativeFeed({
    userId,
    feedType: 'prevented_automatically',
    title: narrative,
    description: `Prevented: ${event.expectedImpact}`,
    domain: event.sourceSignals.find(s => s.includes('domain:'))?.split(':')[1],
    metadata: {
      predictedEventId: event.id,
      actionType,
      category: event.category,
    },
  })
}

/**
 * Generate prevention summary for daily digest
 */
export async function generatePreventionSummary(organizationId: string): Promise<{
  preventedCount: number
  preventedEvents: Array<{
    category: string
    expectedImpact: string
    preventedAt: Date
  }>
}> {
  const supabase = await createClient()

  const { data: prevented } = await supabase
    .from('predicted_events')
    .select('category, expected_impact, prevented_at')
    .eq('organization_id', organizationId)
    .eq('status', 'prevented')
    .gte('prevented_at', new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()) // Last 24 hours
    .order('prevented_at', { ascending: false })

  return {
    preventedCount: prevented?.length || 0,
    preventedEvents: (prevented || []).map(e => ({
      category: e.category,
      expectedImpact: e.expected_impact,
      preventedAt: new Date(e.prevented_at),
    })),
  }
}
