/**
 * ECONOMIC CONTROL ENGINE - User Experience
 * 
 * PHASE 7: Show state changes, not actions
 */

import { createClient } from '@/lib/supabase/server'
import { getStateTrend } from './state-snapshot'
import { getLatestForecast } from './trajectory-forecast'
import { getControlObjectives, calculateCurrentMetrics } from './control-objectives'

export interface EconomicStateMessage {
  type: 'stabilizing' | 'improving' | 'trending_down' | 'optimized'
  message: string
  metrics: {
    spendChange?: number
    loadChange?: number
    stabilityChange?: number
  }
}

/**
 * Generate user-facing state message
 */
export async function generateStateMessage(organizationId: string): Promise<EconomicStateMessage> {
  const supabase = await createClient()

  // Get state trend
  const trend = await getStateTrend(organizationId, 30)
  const metrics = await calculateCurrentMetrics(organizationId)
  const forecast = await getLatestForecast(organizationId, '30d')

  // Determine message type based on trends
  let type: EconomicStateMessage['type'] = 'optimized'
  let message = 'Your operations are optimized'

  if (trend.spendTrend < -5 && trend.loadTrend < -10) {
    type = 'trending_down'
    message = `Projected spend reduced by ${Math.abs(trend.spendTrend).toFixed(0)}%`
  } else if (trend.loadTrend < -5) {
    type = 'stabilizing'
    message = 'Your operations are stabilizing'
  } else if (trend.efficiencyTrend > 5) {
    type = 'improving'
    message = 'Operational efficiency improving'
  }

  // Check if operational interruptions trending to zero
  if (forecast && forecast.expectedIncidents < 1) {
    message = 'Operational interruptions trending to zero'
    type = 'optimized'
  }

  return {
    type,
    message,
    metrics: {
      spendChange: trend.spendTrend,
      loadChange: trend.loadTrend,
      stabilityChange: trend.efficiencyTrend,
    },
  }
}

/**
 * Get economic dashboard summary
 */
export async function getEconomicDashboard(organizationId: string): Promise<{
  currentState: {
    spend: number
    operationalLoad: number
    riskScore: number
    efficiencyScore: number
  }
  trends: {
    spendTrend: number
    loadTrend: number
    riskTrend: number
    efficiencyTrend: number
  }
  forecast: {
    expectedSpend: number
    expectedIncidents: number
    expectedManualWork: number
  }
  objectives: Array<{
    metric: string
    current: number
    target?: number
    progress: number
  }>
  stateMessage: EconomicStateMessage
}> {
  const { getLatestStateSnapshot } = await import('./state-snapshot')
  const state = await getLatestStateSnapshot(organizationId)
  const trend = await getStateTrend(organizationId)
  const forecast = await getLatestForecast(organizationId, '30d')
  const objectives = await getControlObjectives(organizationId)
  const metrics = await calculateCurrentMetrics(organizationId)
  const stateMessage = await generateStateMessage(organizationId)

  const objectivesProgress = objectives.map(obj => ({
    metric: obj.metricName,
    current: metrics[obj.metricName],
    target: obj.targetValue,
    progress: obj.targetValue 
      ? (obj.objectiveType === 'minimize' 
          ? Math.max(0, 1 - (metrics[obj.metricName] / obj.targetValue))
          : metrics[obj.metricName] / obj.targetValue)
      : 0.5,
  }))

  return {
    currentState: {
      spend: state?.subscriptionSpend || 0,
      operationalLoad: state?.operationalLoad || 0,
      riskScore: state?.riskScore || 0.5,
      efficiencyScore: state?.efficiencyScore || 0.5,
    },
    trends: {
      spendTrend: trend.spendTrend,
      loadTrend: trend.loadTrend,
      riskTrend: trend.riskTrend,
      efficiencyTrend: trend.efficiencyTrend,
    },
    forecast: forecast ? {
      expectedSpend: forecast.expectedSpend,
      expectedIncidents: forecast.expectedIncidents,
      expectedManualWork: forecast.expectedManualWork,
    } : {
      expectedSpend: 0,
      expectedIncidents: 0,
      expectedManualWork: 0,
    },
    objectives: objectivesProgress,
    stateMessage,
  }
}
