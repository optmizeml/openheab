/**
 * PHASE 3: System Incident Log
 * 
 * Track system-wide incidents transparently
 */

import { createClient } from '@/lib/supabase/server'

export type ImpactLevel = 'low' | 'medium' | 'high'

export interface SystemIncident {
  id: string
  type: string
  affectedDomain?: string
  description: string
  startedAt: string
  resolvedAt?: string
  impactLevel: ImpactLevel
  metadata?: Record<string, unknown>
  createdAt: string
}

/**
 * Create a system incident
 */
export async function createSystemIncident(
  type: string,
  description: string,
  impactLevel: ImpactLevel = 'medium',
  affectedDomain?: string,
  metadata?: Record<string, unknown>
): Promise<SystemIncident> {
  const supabase = await createClient()
  
  const { data: incident, error } = await supabase
    .from('system_incidents')
    .insert({
      type,
      description,
      impact_level: impactLevel,
      affected_domain: affectedDomain || null,
      metadata: metadata || {},
    })
    .select()
    .single()
  
  if (error || !incident) {
    throw new Error(`Failed to create incident: ${error?.message}`)
  }
  
  return {
    id: incident.id,
    type: incident.type,
    affectedDomain: incident.affected_domain || undefined,
    description: incident.description,
    startedAt: incident.started_at,
    resolvedAt: incident.resolved_at || undefined,
    impactLevel: incident.impact_level as ImpactLevel,
    metadata: incident.metadata || undefined,
    createdAt: incident.created_at,
  }
}

/**
 * Resolve a system incident
 */
export async function resolveSystemIncident(incidentId: string): Promise<void> {
  const supabase = await createClient()
  
  await supabase
    .from('system_incidents')
    .update({
      resolved_at: new Date().toISOString(),
    })
    .eq('id', incidentId)
}

/**
 * Get active incidents
 */
export async function getActiveIncidents(): Promise<SystemIncident[]> {
  const supabase = await createClient()
  
  const { data: incidents } = await supabase
    .from('system_incidents')
    .select('*')
    .is('resolved_at', null)
    .order('started_at', { ascending: false })
  
  return (incidents || []).map(i => ({
    id: i.id,
    type: i.type,
    affectedDomain: i.affected_domain || undefined,
    description: i.description,
    startedAt: i.started_at,
    resolvedAt: i.resolved_at || undefined,
    impactLevel: i.impact_level as ImpactLevel,
    metadata: i.metadata || undefined,
    createdAt: i.created_at,
  }))
}

/**
 * Get recent incidents
 */
export async function getRecentIncidents(limit: number = 50): Promise<SystemIncident[]> {
  const supabase = await createClient()
  
  const { data: incidents } = await supabase
    .from('system_incidents')
    .select('*')
    .order('started_at', { ascending: false })
    .limit(limit)
  
  return (incidents || []).map(i => ({
    id: i.id,
    type: i.type,
    affectedDomain: i.affected_domain || undefined,
    description: i.description,
    startedAt: i.started_at,
    resolvedAt: i.resolved_at || undefined,
    impactLevel: i.impact_level as ImpactLevel,
    metadata: i.metadata || undefined,
    createdAt: i.created_at,
  }))
}
