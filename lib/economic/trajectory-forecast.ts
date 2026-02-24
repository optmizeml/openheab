/**
 * ECONOMIC CONTROL ENGINE - Trajectory Forecasting
 * 
 * PHASE 2: Forecast future organizational state
 */

import { createClient } from '@/lib/supabase/server'
import { getLatestStateSnapshot } from './state-snapshot'

export type ForecastHorizon = '7d' | '30d' | '90d'

export interface TrajectoryForecast {
  id: string
  organizationId: string
  horizon: ForecastHorizon
  expectedSpend: number
  expectedIncidents: number
  expectedManualWork: number
  confidence: number // 0-1
  forecastedAt: Date
  validUntil: Date
  metadata: Record<string, any>
  createdAt: Date
}

/**
 * Generate trajectory forecast
 */
export async function generateTrajectoryForecast(
  organizationId: string,
  horizon: ForecastHorizon
): Promise<TrajectoryForecast> {
  const supabase = await createClient()

  // Get latest state snapshot
  const currentState = await getLatestStateSnapshot(organizationId)
  if (!currentState) {
    throw new Error('No state snapshot found')
  }

  // Get historical snapshots for trend analysis
  const days = horizon === '7d' ? 7 : horizon === '30d' ? 30 : 90
  const { data: historicalSnapshots } = await supabase
    .from('org_state_snapshots')
    .select('*')
    .eq('organization_id', organizationId)
    .gte('timestamp', new Date(Date.now() - days * 2 * 24 * 60 * 60 * 1000).toISOString())
    .order('timestamp', { ascending: true })

  // Get predicted events for horizon
  const horizonDate = new Date(Date.now() + (horizon === '7d' ? 7 : horizon === '30d' ? 30 : 90) * 24 * 60 * 60 * 1000)
  const { data: predictedEvents } = await supabase
    .from('predicted_events')
    .select('*')
    .eq('organization_id', organizationId)
    .in('status', ['watching', 'intervening'])
    .lte('expected_occurrence_at', horizonDate.toISOString())

  // Forecast expected spend
  const expectedSpend = forecastSpend(currentState, historicalSnapshots || [], days)

  // Forecast expected incidents (predicted events that may become real)
  const expectedIncidents = predictedEvents?.filter(e => e.status === 'watching').length || 0

  // Forecast expected manual work (operation items)
  const expectedManualWork = forecastManualWork(currentState, predictedEvents || [], days)

  // Calculate confidence based on historical accuracy
  const confidence = calculateForecastConfidence(organizationId, horizon)

  // Create forecast
  const validUntil = new Date(Date.now() + (horizon === '7d' ? 7 : horizon === '30d' ? 30 : 90) * 24 * 60 * 60 * 1000)

  const { data, error } = await supabase
    .from('trajectory_forecasts')
    .insert({
      organization_id: organizationId,
      horizon,
      expected_spend: expectedSpend,
      expected_incidents: expectedIncidents,
      expected_manual_work: expectedManualWork,
      confidence,
      valid_until: validUntil.toISOString(),
    })
    .select()
    .single()

  if (error) {
    throw new Error(`Failed to create trajectory forecast: ${error.message}`)
  }

  return mapToTrajectoryForecast(data)
}

/**
 * Forecast spend based on trends
 */
function forecastSpend(
  currentState: any,
  historicalSnapshots: any[],
  days: number
): number {
  if (historicalSnapshots.length < 2) {
    // Not enough history - use current spend
    return currentState.subscriptionSpend * (days / 30)
  }

  // Calculate trend
  const first = historicalSnapshots[0]
  const last = historicalSnapshots[historicalSnapshots.length - 1]
  const daysBetween = (new Date(last.timestamp).getTime() - new Date(first.timestamp).getTime()) / (1000 * 60 * 60 * 24)
  
  if (daysBetween === 0) {
    return currentState.subscriptionSpend * (days / 30)
  }

  const spendPerDay = (last.subscription_spend - first.subscription_spend) / daysBetween
  const projectedSpend = currentState.subscriptionSpend + (spendPerDay * days)

  return Math.max(0, projectedSpend)
}

/**
 * Forecast manual work
 */
function forecastManualWork(
  currentState: any,
  predictedEvents: any[],
  days: number
): number {
  // Base on current operational load
  const baseLoad = currentState.operationalLoad

  // Add predicted events that may require manual work
  const predictedManualWork = predictedEvents.filter(e => 
    e.status === 'watching' && e.prevention_possible === false
  ).length

  // Estimate based on historical rate
  const dailyRate = baseLoad / 30 // Assume current load is 30-day average
  const projectedLoad = dailyRate * days + predictedManualWork

  return Math.ceil(projectedLoad)
}

/**
 * Calculate forecast confidence based on historical accuracy
 */
async function calculateForecastConfidence(
  organizationId: string,
  horizon: ForecastHorizon
): Promise<number> {
  const supabase = await createClient()

  // Get recent forecast accuracy
  const { data: accuracy } = await supabase
    .from('forecast_accuracy')
    .select('divergence_percentage, trajectory_forecasts!inner(horizon, organization_id)')
    .eq('trajectory_forecasts.organization_id', organizationId)
    .eq('trajectory_forecasts.horizon', horizon)
    .order('measured_at', { ascending: false })
    .limit(10)

  if (!accuracy || accuracy.length === 0) {
    return 0.6 // Default confidence
  }

  // Calculate average divergence
  const avgDivergence = accuracy.reduce((sum, a) => sum + Math.abs(a.divergence_percentage), 0) / accuracy.length

  // Lower divergence = higher confidence
  // 0% divergence = 1.0 confidence, 50% divergence = 0.5 confidence
  const confidence = Math.max(0.3, Math.min(0.95, 1 - (avgDivergence / 100)))

  return confidence
}

/**
 * Get latest forecast for organization
 */
export async function getLatestForecast(
  organizationId: string,
  horizon: ForecastHorizon
): Promise<TrajectoryForecast | null> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('trajectory_forecasts')
    .select('*')
    .eq('organization_id', organizationId)
    .eq('horizon', horizon)
    .gt('valid_until', new Date().toISOString())
    .order('forecasted_at', { ascending: false })
    .limit(1)
    .single()

  if (error || !data) {
    return null
  }

  return mapToTrajectoryForecast(data)
}

// Helper functions

function mapToTrajectoryForecast(row: any): TrajectoryForecast {
  return {
    id: row.id,
    organizationId: row.organization_id,
    horizon: row.horizon,
    expectedSpend: parseFloat(row.expected_spend),
    expectedIncidents: row.expected_incidents,
    expectedManualWork: row.expected_manual_work,
    confidence: parseFloat(row.confidence),
    forecastedAt: new Date(row.forecasted_at),
    validUntil: new Date(row.valid_until),
    metadata: row.metadata || {},
    createdAt: new Date(row.created_at),
  }
}
