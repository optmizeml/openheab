/**
 * ECONOMIC CONTROL ENGINE - Stability Loop
 * 
 * PHASE 6: Measure actual vs forecast and recalibrate
 */

import { createClient } from '@/lib/supabase/server'
import { getLatestStateSnapshot } from './state-snapshot'
import { getLatestForecast } from './trajectory-forecast'

/**
 * Measure forecast accuracy and record divergence
 */
export async function measureForecastAccuracy(organizationId: string): Promise<void> {
  const supabase = await createClient()

  // Get forecasts that have passed their valid_until date
  const { data: expiredForecasts } = await supabase
    .from('trajectory_forecasts')
    .select('*')
    .eq('organization_id', organizationId)
    .lte('valid_until', new Date().toISOString())
    .order('forecasted_at', { ascending: false })
    .limit(10)

  if (!expiredForecasts || expiredForecasts.length === 0) {
    return
  }

  // Get actual state snapshot for comparison
  const actualState = await getLatestStateSnapshot(organizationId)
  if (!actualState) {
    return
  }

  for (const forecast of expiredForecasts) {
    // Calculate divergence for each metric
    const spendDivergence = calculateDivergence(forecast.expected_spend, actualState.subscriptionSpend)
    const incidentsDivergence = calculateDivergence(forecast.expected_incidents, actualState.operationalLoad)
    const manualWorkDivergence = calculateDivergence(forecast.expected_manual_work, actualState.operationalLoad)

    // Record accuracy
    await supabase
      .from('forecast_accuracy')
      .insert([
        {
          forecast_id: forecast.id,
          metric_name: 'spend',
          forecasted_value: forecast.expected_spend,
          actual_value: actualState.subscriptionSpend,
          divergence_percentage: spendDivergence,
        },
        {
          forecast_id: forecast.id,
          metric_name: 'incidents',
          forecasted_value: forecast.expected_incidents,
          actual_value: actualState.operationalLoad,
          divergence_percentage: incidentsDivergence,
        },
        {
          forecast_id: forecast.id,
          metric_name: 'manual_work',
          forecasted_value: forecast.expected_manual_work,
          actual_value: actualState.operationalLoad,
          divergence_percentage: manualWorkDivergence,
        },
      ])
  }
}

/**
 * Check if recalibration is needed
 */
export async function checkRecalibrationNeeded(organizationId: string): Promise<boolean> {
  const supabase = await createClient()

  // Get recent forecast accuracy
  const { data: accuracy } = await supabase
    .from('forecast_accuracy')
    .select('divergence_percentage, trajectory_forecasts!inner(organization_id)')
    .eq('trajectory_forecasts.organization_id', organizationId)
    .order('measured_at', { ascending: false })
    .limit(5)

  if (!accuracy || accuracy.length === 0) {
    return false
  }

  // Calculate average divergence
  const avgDivergence = accuracy.reduce((sum, a) => sum + Math.abs(a.divergence_percentage), 0) / accuracy.length

  // Recalibrate if average divergence > 20%
  return avgDivergence > 20
}

/**
 * Recalibrate forecast model
 */
export async function recalibrateForecastModel(organizationId: string): Promise<void> {
  const supabase = await createClient()

  // Get historical accuracy data
  const { data: accuracy } = await supabase
    .from('forecast_accuracy')
    .select('*')
    .order('measured_at', { ascending: false })
    .limit(20)

  // Adjust forecast confidence based on accuracy
  // This would update the forecast generation algorithm
  // For now, just regenerate forecasts with adjusted confidence

  // Regenerate forecasts
  const { generateTrajectoryForecast } = await import('./trajectory-forecast')
  await generateTrajectoryForecast(organizationId, '7d')
  await generateTrajectoryForecast(organizationId, '30d')
  await generateTrajectoryForecast(organizationId, '90d')
}

/**
 * Process stability loop for organization
 */
export async function processStabilityLoop(organizationId: string): Promise<void> {
  // Measure accuracy
  await measureForecastAccuracy(organizationId)

  // Check if recalibration needed
  const needsRecalibration = await checkRecalibrationNeeded(organizationId)
  if (needsRecalibration) {
    await recalibrateForecastModel(organizationId)
  }
}

// Helper functions

function calculateDivergence(forecasted: number, actual: number): number {
  if (forecasted === 0) {
    return actual > 0 ? 100 : 0
  }
  return Math.abs((actual - forecasted) / forecasted) * 100
}
