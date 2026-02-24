/**
 * COORDINATION GRAVITY LAYER — Market Memory
 * Tracks operational reputation score for organizations.
 */

import { createClient } from '@/lib/supabase/server'
import { getParticipationClass } from './participation'

/**
 * SECTION 6: Compute operational reputation score for organization.
 */
export async function computeReputationScore(organizationId: string): Promise<number> {
  const supabase = await createClient()
  
  // Check existing score
  const { data: existing } = await supabase
    .from('operational_reputation')
    .select('*')
    .eq('organization_id', organizationId)
    .single()
  
  if (existing && (existing as any).last_calculated_at) {
    const lastCalculated = new Date((existing as any).last_calculated_at)
    const daysSince = (Date.now() - lastCalculated.getTime()) / (24 * 60 * 60 * 1000)
    if (daysSince < 1) {
      // Use cached score if calculated today
      return parseFloat((existing as any).reputation_score ?? 0.5)
    }
  }
  
  // Compute factors
  const [settlementReliability, assumptionAccuracy, contradictionFreq, divergenceRate, participation] = await Promise.all([
    computeSettlementReliability(organizationId),
    computeAssumptionAccuracy(organizationId),
    computeContradictionFrequency(organizationId),
    computeDivergenceResolutionRate(organizationId),
    getParticipationClass(organizationId),
  ])
  
  // Weighted reputation score
  const reputationScore =
    settlementReliability * 0.30 +
    assumptionAccuracy * 0.30 +
    (1 - contradictionFreq) * 0.20 + // Lower contradiction = higher reputation
    divergenceRate * 0.20
  
  // Participation bonus/penalty
  const participationMultiplier: Record<string, number> = {
    native: 1.1,
    connected: 1.0,
    unverified: 0.8,
    adversarial: 0.5,
  }
  const adjustedScore = Math.min(1.0, reputationScore * (participationMultiplier[participation] ?? 1.0))
  
  // Get interaction counts
  const { data: intents } = await supabase
    .from('transaction_intents')
    .select('decision, reason_code')
    .eq('organization_id', organizationId)
    .gte('decision_at', new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString())
  
  const totalInteractions = intents?.length ?? 0
  const successfulInteractions = intents?.filter((i: any) => i.decision === 'allow' && i.reason_code !== 'CONTRADICTION').length ?? 0
  
  // Store reputation
  await supabase
    .from('operational_reputation')
    .upsert({
      organization_id: organizationId,
      reputation_score: adjustedScore,
      settlement_reliability: settlementReliability,
      assumption_accuracy: assumptionAccuracy,
      contradiction_frequency: contradictionFreq,
      divergence_resolution_rate: divergenceRate,
      network_participation_level: participation,
      total_interactions: totalInteractions,
      successful_interactions: successfulInteractions,
      last_calculated_at: new Date().toISOString(),
    }, {
      onConflict: 'organization_id',
    })
  
  return adjustedScore
}

async function computeSettlementReliability(organizationId: string): Promise<number> {
  const supabase = await createClient()
  
  const { data: settlements } = await supabase
    .from('settlement_records')
    .select('settlement_status')
    .or(`org_a_id.eq.${organizationId},org_b_id.eq.${organizationId}`)
    .limit(100)
  
  if (!settlements || settlements.length === 0) return 0.5
  
  const successful = settlements.filter((s: any) => s.settlement_status === 'settled').length
  return successful / settlements.length
}

async function computeAssumptionAccuracy(organizationId: string): Promise<number> {
  const supabase = await createClient()
  
  const { data: derivedStates } = await supabase
    .from('derived_states')
    .select('finality_level, assumed_state')
    .eq('organization_id', organizationId)
    .eq('assumed_state', true)
    .limit(100)
  
  if (!derivedStates || derivedStates.length === 0) return 0.5
  
  const irreversible = derivedStates.filter((s: any) => s.finality_level === 'irreversible').length
  return irreversible / derivedStates.length
}

async function computeContradictionFrequency(organizationId: string): Promise<number> {
  const supabase = await createClient()
  
  const { data: intents } = await supabase
    .from('transaction_intents')
    .select('reason_code')
    .eq('organization_id', organizationId)
    .gte('decision_at', new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString())
    .limit(1000)
  
  if (!intents || intents.length === 0) return 0
  
  const contradictions = intents.filter((i: any) => i.reason_code === 'CONTRADICTION').length
  return contradictions / intents.length
}

async function computeDivergenceResolutionRate(organizationId: string): Promise<number> {
  const supabase = await createClient()
  
  const { data: divergences } = await supabase
    .from('state_divergences')
    .select('resolution_status')
    .eq('organization_id', organizationId)
    .limit(100)
  
  if (!divergences || divergences.length === 0) return 1.0 // No divergences = perfect rate
  
  const resolved = divergences.filter((d: any) => d.resolution_status === 'resolved').length
  return resolved / divergences.length
}

/**
 * SECTION 6: Get reputation score (publicly exposable).
 */
export async function getReputationScore(organizationId: string): Promise<{
  reputation_score: number
  network_participation_level: string
  settlement_reliability: number
  assumption_accuracy: number
  contradiction_frequency: number
}> {
  const score = await computeReputationScore(organizationId)
  const supabase = await createClient()
  
  const { data } = await supabase
    .from('operational_reputation')
    .select('*')
    .eq('organization_id', organizationId)
    .single()
  
  if (!data) {
    return {
      reputation_score: score,
      network_participation_level: 'unverified',
      settlement_reliability: 0.5,
      assumption_accuracy: 0.5,
      contradiction_frequency: 0,
    }
  }
  
  return {
    reputation_score: parseFloat((data as any).reputation_score ?? 0.5),
    network_participation_level: (data as any).network_participation_level ?? 'unverified',
    settlement_reliability: parseFloat((data as any).settlement_reliability ?? 0.5),
    assumption_accuracy: parseFloat((data as any).assumption_accuracy ?? 0.5),
    contradiction_frequency: parseFloat((data as any).contradiction_frequency ?? 0),
  }
}

/**
 * Alias for getReputationScore (ECL compatibility).
 */
export const getOperationalReputation = getReputationScore
