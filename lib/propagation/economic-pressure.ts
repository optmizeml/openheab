/**
 * NETWORK PROPAGATION ENGINE — Economic pressure per workflow
 * Fallback cost + trust tier + violation history => recommendation (optional | recommended | required).
 */

import { createClient } from '@/lib/supabase/server'
import { calculateFallbackCost } from '@/lib/propagation/fallback-cost'
import { getTrustTier } from '@/lib/ecosystem/trust-tiers'
import { computeWorkflowRequirementState } from '@/lib/propagation/workflow-requirement-engine'

export interface WorkflowPressureResult {
  fallbackCostPerRequest: number
  expectedDisputeCost: number
  expectedDelayCost: number
  expectedManualMinutes: number
  expectedLiabilityRisk: number
  recommendation: 'optional' | 'recommended' | 'required'
  requirementState?: import('./workflow-requirement-engine').WorkflowRequirementState
}

export async function computeWorkflowPressure(params: {
  system: string
  workflow: string
  orgId?: string
}): Promise<WorkflowPressureResult> {
  const fallback = await calculateFallbackCost(params.system, params.workflow)
  const COST_PER_DISPUTE = 50
  const COST_PER_DELAY_HOUR = 10
  const LIABILITY_FACTOR = 1.5

  const expectedDisputeCost = fallback.historicalDisputeProbability * COST_PER_DISPUTE
  const expectedDelayCost = fallback.operationalDelayHours * COST_PER_DELAY_HOUR
  const expectedManualMinutes = fallback.expectedManualHandlingMinutes
  const fallbackCostPerRequest = fallback.costPerRequestExtra
  let expectedLiabilityRisk = fallback.costPerRequestExtra * (fallback.errorLikelihood || 0.02) * LIABILITY_FACTOR

  if (params.orgId) {
    try {
      const tier = await getTrustTier(params.orgId)
      if (tier.trustTier === 'flagged') expectedLiabilityRisk *= 2
    } catch {
      // ignore
    }
  }

  const state = await computeWorkflowRequirementState({
    system: params.system,
    workflowName: params.workflow,
    organizationId: params.orgId,
  })

  let recommendation: 'optional' | 'recommended' | 'required' = 'optional'
  if (state.required) recommendation = 'required'
  else if (state.recommended) recommendation = 'recommended'

  return {
    fallbackCostPerRequest,
    expectedDisputeCost,
    expectedDelayCost,
    expectedManualMinutes,
    expectedLiabilityRisk,
    recommendation,
    requirementState: state,
  }
}
