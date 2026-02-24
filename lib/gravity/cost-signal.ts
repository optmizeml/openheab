/**
 * COORDINATION GRAVITY LAYER — Operational Cost Signal
 * Computes estimated cost of NOT trusting ExecutionOS.
 */

import { createClient } from '@/lib/supabase/server'
import type { ParticipationClass } from './participation'

export interface OperationalCost {
  manual_review_time: number // minutes
  dispute_probability: number // 0-1
  settlement_delay: number // hours
  liability_risk: number // 0-1
  total_cost_estimate: number // normalized cost score
}

/**
 * SECTION 2: Compute operational cost of NOT trusting ExecutionOS.
 */
export async function computeOperationalCost(params: {
  organizationId?: string
  counterpartyId?: string
  participationClass?: ParticipationClass
}): Promise<OperationalCost> {
  const supabase = await createClient()
  
  // Base costs for unverified participants
  let manualReviewTime = 15 // minutes
  let disputeProbability = 0.15 // 15%
  let settlementDelay = 24 // hours
  let liabilityRisk = 0.20 // 20%
  
  // Adjust based on participation class
  if (params.participationClass === 'native') {
    manualReviewTime = 0
    disputeProbability = 0.01
    settlementDelay = 0
    liabilityRisk = 0.01
  } else if (params.participationClass === 'connected') {
    manualReviewTime = 5
    disputeProbability = 0.05
    settlementDelay = 2
    liabilityRisk = 0.05
  } else if (params.participationClass === 'adversarial') {
    manualReviewTime = 60
    disputeProbability = 0.50
    settlementDelay = 168 // 1 week
    liabilityRisk = 0.75
  }
  
  // Adjust based on historical data if available
  if (params.organizationId) {
    const { data: reputation } = await supabase
      .from('operational_reputation')
      .select('contradiction_frequency, settlement_reliability')
      .eq('organization_id', params.organizationId)
      .single()
    
    if (reputation) {
      const contradictionRate = parseFloat((reputation as any).contradiction_frequency ?? 0)
      const reliability = parseFloat((reputation as any).settlement_reliability ?? 0.5)
      
      disputeProbability = Math.max(disputeProbability, contradictionRate)
      liabilityRisk = Math.max(liabilityRisk, 1 - reliability)
    }
    
    // RELIANCE MANDATE: Factor in counterfactual executions (increases operational cost)
    const { data: counterfactuals } = await supabase
      .from('reliance_violations')
      .select('violation_count')
      .eq('organization_id', params.organizationId)
      .eq('violation_type', 'counterfactual_execution')
      .gte('created_at', new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString())
    
    const counterfactualCount = counterfactuals?.reduce((sum, v: any) => sum + (v.violation_count ?? 1), 0) ?? 0
    if (counterfactualCount > 0) {
      // Each counterfactual execution adds operational cost
      manualReviewTime += counterfactualCount * 10 // 10 minutes per violation
      disputeProbability = Math.min(1.0, disputeProbability + counterfactualCount * 0.05) // +5% per violation
      liabilityRisk = Math.min(1.0, liabilityRisk + counterfactualCount * 0.10) // +10% per violation
    }
  }
  
  // Compute total cost estimate (normalized 0-100)
  const totalCostEstimate =
    manualReviewTime * 2 + // 2 points per minute
    disputeProbability * 30 + // 30 points per 1% dispute probability
    settlementDelay * 0.5 + // 0.5 points per hour delay
    liabilityRisk * 40 // 40 points per 1% liability risk
  
  return {
    manual_review_time: manualReviewTime,
    dispute_probability: disputeProbability,
    settlement_delay: settlementDelay,
    liability_risk: liabilityRisk,
    total_cost_estimate: Math.min(100, totalCostEstimate),
  }
}
