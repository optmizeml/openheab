/**
 * PHASE 7: SLA Ready Events
 * 
 * Emit events for monitoring systems:
 * - RunDelayed
 * - RunRecovered
 * - ManualAssistRequired
 */

import { createClient } from '@/lib/supabase/server'

export type SLAEventType = 
  | 'RunDelayed'
  | 'RunRecovered'
  | 'ManualAssistRequired'
  | 'RunCompleted'
  | 'RunFailed'

export interface SLAEvent {
  id: string
  eventType: SLAEventType
  runId?: string
  organizationId?: string
  userId?: string
  domain?: string
  details?: Record<string, unknown>
  createdAt: string
}

/**
 * Emit an SLA event
 */
export async function emitSLAEvent(
  eventType: SLAEventType,
  details: {
    runId?: string
    organizationId?: string
    userId?: string
    domain?: string
    [key: string]: unknown
  }
): Promise<void> {
  const supabase = await createClient()
  
  await supabase
    .from('sla_events')
    .insert({
      event_type: eventType,
      run_id: details.runId || null,
      organization_id: details.organizationId || null,
      user_id: details.userId || null,
      domain: details.domain || null,
      details: details,
    })
}

/**
 * Get SLA events for monitoring
 */
export async function getSLAEvents(
  organizationId?: string,
  userId?: string,
  limit: number = 100
): Promise<SLAEvent[]> {
  const supabase = await createClient()
  
  let query = supabase
    .from('sla_events')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit)
  
  if (organizationId) {
    query = query.eq('organization_id', organizationId)
  } else if (userId) {
    query = query.eq('user_id', userId)
  }
  
  const { data: events } = await query
  
  return (events || []).map(e => ({
    id: e.id,
    eventType: e.event_type as SLAEventType,
    runId: e.run_id || undefined,
    organizationId: e.organization_id || undefined,
    userId: e.user_id || undefined,
    domain: e.domain || undefined,
    details: e.details || undefined,
    createdAt: e.created_at,
  }))
}
