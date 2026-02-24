/**
 * Failure Budget & Incident Mode
 * 
 * Tracks errors per connector and trips circuit breakers
 */

import { createClient } from '@/lib/supabase/server'
import { connectorRegistry } from '@/lib/connectors'

export interface FailureBudget {
  connectorId: string
  window: 'hour' | 'day'
  errorCount: number
  threshold: number
  tripped: boolean
  trippedAt?: string
}

export interface Incident {
  id: string
  connectorId: string
  action: string
  error: string
  stackTrace?: string
  timestamp: string
}

const FAILURE_THRESHOLDS = {
  hour: 10, // 10 errors per hour
  day: 50, // 50 errors per day
}

/**
 * Record connector error
 */
export async function recordConnectorError(
  connectorId: string,
  action: string,
  error: string,
  stackTrace?: string
): Promise<void> {
  const supabase = await createClient()

  // Record incident
  await supabase.from('connector_incidents').insert({
    id: `incident_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
    connector_id: connectorId,
    action: action,
    error: error,
    stack_trace: stackTrace,
    created_at: new Date().toISOString(),
  })

  // Check if threshold exceeded
  await checkFailureBudget(connectorId)
}

/**
 * Check failure budget for connector
 */
export async function checkFailureBudget(connectorId: string): Promise<FailureBudget | null> {
  const supabase = await createClient()
  const now = new Date()
  const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000)
  const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000)

  // Count errors in last hour
  const { data: hourErrors } = await supabase
    .from('connector_incidents')
    .select('id')
    .eq('connector_id', connectorId)
    .gte('created_at', oneHourAgo.toISOString())

  const hourCount = hourErrors?.length || 0

  // Count errors in last day
  const { data: dayErrors } = await supabase
    .from('connector_incidents')
    .select('id')
    .eq('connector_id', connectorId)
    .gte('created_at', oneDayAgo.toISOString())

  const dayCount = dayErrors?.length || 0

  // Check if threshold exceeded
  const hourTripped = hourCount >= FAILURE_THRESHOLDS.hour
  const dayTripped = dayCount >= FAILURE_THRESHOLDS.day

  if (hourTripped || dayTripped) {
    // Trip circuit breaker
    await tripCircuitBreaker(connectorId, hourTripped ? 'hour' : 'day')

    return {
      connectorId,
      window: hourTripped ? 'hour' : 'day',
      errorCount: hourTripped ? hourCount : dayCount,
      threshold: hourTripped ? FAILURE_THRESHOLDS.hour : FAILURE_THRESHOLDS.day,
      tripped: true,
      trippedAt: new Date().toISOString(),
    }
  }

  return null
}

/**
 * Trip circuit breaker for connector
 */
async function tripCircuitBreaker(connectorId: string, window: 'hour' | 'day'): Promise<void> {
  const supabase = await createClient()

  // Check if already tripped
  const { data: existing } = await supabase
    .from('circuit_breakers')
    .select('*')
    .eq('connector_id', connectorId)
    .eq('tripped', true)
    .single()

  if (existing) {
    return // Already tripped
  }

  // Trip circuit breaker
  await supabase.from('circuit_breakers').insert({
    id: `breaker_${Date.now()}`,
    connector_id: connectorId,
    tripped: true,
    tripped_at: new Date().toISOString(),
    reason: `Error rate exceeded ${window} threshold`,
  })

  // Emit event
  await supabase.from('events').insert({
    kind: 'circuit_breaker_tripped',
    data: {
      connectorId,
      window,
      message: `Connector ${connectorId} is unstable. Switching to fallback approach.`,
    },
    created_at: new Date().toISOString(),
  })
}

/**
 * Check if circuit breaker is tripped
 */
export async function isCircuitBreakerTripped(connectorId: string): Promise<boolean> {
  const supabase = await createClient()

  const { data } = await supabase
    .from('circuit_breakers')
    .select('*')
    .eq('connector_id', connectorId)
    .eq('tripped', true)
    .single()

  return !!data
}

/**
 * Reset circuit breaker (manual or after cooldown)
 */
export async function resetCircuitBreaker(connectorId: string): Promise<void> {
  const supabase = await createClient()

  await supabase
    .from('circuit_breakers')
    .update({
      tripped: false,
      reset_at: new Date().toISOString(),
    })
    .eq('connector_id', connectorId)
    .eq('tripped', true)
}

/**
 * Get top failing connectors
 */
export async function getTopFailingConnectors(limit: number = 10): Promise<Array<{
  connectorId: string
  errorCount: number
  lastError: string
}>> {
  const supabase = await createClient()
  const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()

  const { data: incidents } = await supabase
    .from('connector_incidents')
    .select('connector_id, created_at')
    .gte('created_at', oneDayAgo)

  if (!incidents) {
    return []
  }

  // Group by connector
  const counts: Record<string, { count: number; lastError: string }> = {}
  for (const incident of incidents) {
    if (!counts[incident.connector_id]) {
      counts[incident.connector_id] = { count: 0, lastError: incident.created_at }
    }
    counts[incident.connector_id].count++
    if (incident.created_at > counts[incident.connector_id].lastError) {
      counts[incident.connector_id].lastError = incident.created_at
    }
  }

  // Sort by count
  return Object.entries(counts)
    .map(([connectorId, data]) => ({
      connectorId,
      errorCount: data.count,
      lastError: data.lastError,
    }))
    .sort((a, b) => b.errorCount - a.errorCount)
    .slice(0, limit)
}

/**
 * Get last N incidents
 */
export async function getLastIncidents(limit: number = 50): Promise<Incident[]> {
  const supabase = await createClient()

  const { data } = await supabase
    .from('connector_incidents')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit)

  if (!data) {
    return []
  }

  return data.map(i => ({
    id: i.id,
    connectorId: i.connector_id,
    action: i.action,
    error: i.error,
    stackTrace: i.stack_trace,
    timestamp: i.created_at,
  }))
}

/**
 * Export incident bundle
 */
export async function exportIncidentBundle(connectorId?: string): Promise<string> {
  const supabase = await createClient()
  const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()

  let query = supabase
    .from('connector_incidents')
    .select('*')
    .gte('created_at', oneDayAgo)

  if (connectorId) {
    query = query.eq('connector_id', connectorId)
  }

  const { data: incidents } = await query.order('created_at', { ascending: false })

  // Get circuit breakers
  const { data: breakers } = await supabase
    .from('circuit_breakers')
    .select('*')
    .eq('tripped', true)

  const bundle = {
    timestamp: new Date().toISOString(),
    incidents: incidents || [],
    circuitBreakers: breakers || [],
    summary: {
      totalIncidents: incidents?.length || 0,
      trippedConnectors: breakers?.length || 0,
    },
  }

  return JSON.stringify(bundle, null, 2)
}
