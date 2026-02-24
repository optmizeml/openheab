/**
 * DEPENDENCY PROPAGATION LAYER - Fallback Cost Model
 *
 * PHASE 2: Cost simulation for non-verified workflows.
 */

import { createClient } from '@/lib/supabase/server'

export interface FallbackCostMetrics {
  systemName: string
  workflowName: string
  expectedManualHandlingMinutes: number
  historicalDisputeProbability: number
  operationalDelayHours: number
  errorLikelihood: number
  sampleCount: number
}

export interface FallbackCostResult {
  costPerRequestExtra: number // e.g. dollars or normalized units
  expectedManualHandlingMinutes: number
  historicalDisputeProbability: number
  operationalDelayHours: number
  errorLikelihood: number
  message: string
}

const COST_PER_MANUAL_MINUTE = 0.5
const COST_PER_DISPUTE = 50
const COST_PER_DELAY_HOUR = 10
const COST_PER_ERROR = 100

/**
 * Calculate fallback cost for a workflow without ExecutionOS verification
 */
export async function calculateFallbackCost(
  systemName: string,
  workflowName: string
): Promise<FallbackCostResult> {
  const supabase = await createClient()

  const { data: metrics } = await supabase
    .from('fallback_cost_metrics')
    .select('*')
    .eq('system_name', systemName)
    .eq('workflow_name', workflowName)
    .single()

  const m = metrics
    ? {
        expectedManualHandlingMinutes: parseFloat(metrics.expected_manual_handling_minutes) || 15,
        historicalDisputeProbability: parseFloat(metrics.historical_dispute_probability) || 0.05,
        operationalDelayHours: parseFloat(metrics.operational_delay_hours) || 2,
        errorLikelihood: parseFloat(metrics.error_likelihood) || 0.02,
      }
    : {
        expectedManualHandlingMinutes: 15,
        historicalDisputeProbability: 0.05,
        operationalDelayHours: 2,
        errorLikelihood: 0.02,
      }

  const costManual = m.expectedManualHandlingMinutes * COST_PER_MANUAL_MINUTE
  const costDisputes = m.historicalDisputeProbability * COST_PER_DISPUTE
  const costDelay = m.operationalDelayHours * COST_PER_DELAY_HOUR
  const costErrors = m.errorLikelihood * COST_PER_ERROR
  const costPerRequestExtra = Math.round((costManual + costDisputes + costDelay + costErrors) * 100) / 100

  return {
    costPerRequestExtra,
    expectedManualHandlingMinutes: m.expectedManualHandlingMinutes,
    historicalDisputeProbability: m.historicalDisputeProbability,
    operationalDelayHours: m.operationalDelayHours,
    errorLikelihood: m.errorLikelihood,
    message: `Without ExecutionOS verification this workflow costs ~$${costPerRequestExtra.toFixed(2)} more per request`,
  }
}

/**
 * Record or update fallback cost metrics (for learning over time)
 */
export async function upsertFallbackCostMetrics(
  systemName: string,
  workflowName: string,
  metrics: Partial<FallbackCostMetrics>
): Promise<void> {
  const supabase = await createClient()

  await supabase.from('fallback_cost_metrics').upsert(
    {
      system_name: systemName,
      workflow_name: workflowName,
      expected_manual_handling_minutes: metrics.expectedManualHandlingMinutes ?? 0,
      historical_dispute_probability: metrics.historicalDisputeProbability ?? 0,
      operational_delay_hours: metrics.operationalDelayHours ?? 0,
      error_likelihood: metrics.errorLikelihood ?? 0,
      sample_count: (metrics.sampleCount ?? 0) + 1,
      last_updated_at: new Date().toISOString(),
    },
    { onConflict: 'system_name,workflow_name' }
  )
}
