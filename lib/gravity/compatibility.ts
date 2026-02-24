/**
 * COORDINATION GRAVITY LAYER — Trust Routing
 * Computes compatibility score between organizations for counterparty selection.
 */

import { createClient } from '@/lib/supabase/server'
import { getParticipationClass } from './participation'

/**
 * SECTION 3: Compute compatibility score between two organizations.
 * Factors: shared settlement success, assumed_state reliability, contradiction rate, integration stage.
 */
export async function computeCompatibilityScore(params: {
  orgAId: string
  orgBId: string
}): Promise<number> {
  const supabase = await createClient()
  
  // Check existing score
  const { data: existing } = await supabase
    .from('counterparty_compatibility')
    .select('*')
    .or(`org_a_id.eq.${params.orgAId},org_b_id.eq.${params.orgAId}`)
    .or(`org_a_id.eq.${params.orgBId},org_b_id.eq.${params.orgBId}`)
    .single()
  
  if (existing && (existing as any).last_interaction_at) {
    const lastInteraction = new Date((existing as any).last_interaction_at)
    const daysSince = (Date.now() - lastInteraction.getTime()) / (24 * 60 * 60 * 1000)
    if (daysSince < 7) {
      // Use cached score if recent
      return parseFloat((existing as any).compatibility_score ?? 0.5)
    }
  }
  
  // Compute factors
  const [settlementSuccess, assumedReliability, contradictionRate, integrationMatch] = await Promise.all([
    computeSharedSettlementSuccess(params.orgAId, params.orgBId),
    computeAssumedStateReliability(params.orgAId, params.orgBId),
    computeContradictionRate(params.orgAId, params.orgBId),
    computeIntegrationStageMatch(params.orgAId, params.orgBId),
  ])
  
  // Weighted compatibility score
  const compatibilityScore =
    settlementSuccess * 0.35 +
    assumedReliability * 0.30 +
    (1 - contradictionRate) * 0.25 + // Lower contradiction = higher compatibility
    (integrationMatch ? 0.10 : 0)
  
  // Store score
  await supabase
    .from('counterparty_compatibility')
    .upsert({
      org_a_id: params.orgAId,
      org_b_id: params.orgBId,
      compatibility_score: compatibilityScore,
      shared_settlement_success_rate: settlementSuccess,
      assumed_state_reliability: assumedReliability,
      contradiction_rate: contradictionRate,
      integration_stage_match: integrationMatch,
      last_interaction_at: new Date().toISOString(),
      calculated_at: new Date().toISOString(),
    }, {
      onConflict: 'org_a_id,org_b_id',
    })
  
  return compatibilityScore
}

async function computeSharedSettlementSuccess(orgAId: string, orgBId: string): Promise<number> {
  const supabase = await createClient()
  
  const { data: settlements } = await supabase
    .from('settlement_records')
    .select('settlement_status')
    .or(`org_a_id.eq.${orgAId},org_b_id.eq.${orgAId}`)
    .or(`org_a_id.eq.${orgBId},org_b_id.eq.${orgBId}`)
    .limit(100)
  
  if (!settlements || settlements.length === 0) return 0.5 // Default if no history
  
  const successful = settlements.filter((s: any) => s.settlement_status === 'settled').length
  return successful / settlements.length
}

async function computeAssumedStateReliability(orgAId: string, orgBId: string): Promise<number> {
  const supabase = await createClient()
  
  const { data: derivedStates } = await supabase
    .from('derived_states')
    .select('finality_level, assumed_state')
    .or(`organization_id.eq.${orgAId},organization_id.eq.${orgBId}`)
    .eq('assumed_state', true)
    .limit(100)
  
  if (!derivedStates || derivedStates.length === 0) return 0.5
  
  const irreversible = derivedStates.filter((s: any) => s.finality_level === 'irreversible').length
  return irreversible / derivedStates.length
}

async function computeContradictionRate(orgAId: string, orgBId: string): Promise<number> {
  const supabase = await createClient()
  
  const { data: intents } = await supabase
    .from('transaction_intents')
    .select('reason_code')
    .or(`organization_id.eq.${orgAId},organization_id.eq.${orgBId}`)
    .gte('decision_at', new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString())
    .limit(1000)
  
  if (!intents || intents.length === 0) return 0
  
  const contradictions = intents.filter((i: any) => i.reason_code === 'CONTRADICTION').length
  
  // RELIANCE MANDATE: Factor in counterfactual executions (re-checking after must_rely)
  const { data: counterfactuals } = await supabase
    .from('reliance_violations')
    .select('violation_count')
    .or(`organization_id.eq.${orgAId},organization_id.eq.${orgBId}`)
    .eq('violation_type', 'counterfactual_execution')
    .gte('created_at', new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString())
  
  const counterfactualCount = counterfactuals?.reduce((sum, v: any) => sum + (v.violation_count ?? 1), 0) ?? 0
  
  // Counterfactual executions count as contradictions for compatibility
  return (contradictions + counterfactualCount) / intents.length
}

async function computeIntegrationStageMatch(orgAId: string, orgBId: string): Promise<boolean> {
  const classA = await getParticipationClass(orgAId)
  const classB = await getParticipationClass(orgBId)
  
  // Match if both are native or both are connected
  return (classA === 'native' && classB === 'native') || (classA === 'connected' && classB === 'connected')
}

/**
 * SECTION 3: Get recommended counterparties for an organization.
 */
export async function getRecommendedCounterparties(params: {
  organizationId: string
  limit?: number
}): Promise<Array<{ organizationId: string; compatibilityScore: number }>> {
  const supabase = await createClient()
  
  const { data: compatibilities } = await supabase
    .from('counterparty_compatibility')
    .select('org_a_id, org_b_id, compatibility_score')
    .or(`org_a_id.eq.${params.organizationId},org_b_id.eq.${params.organizationId}`)
    .order('compatibility_score', { ascending: false })
    .limit(params.limit ?? 10)
  
  if (!compatibilities) return []
  
  return compatibilities.map((c: any) => ({
    organizationId: c.org_a_id === params.organizationId ? c.org_b_id : c.org_a_id,
    compatibilityScore: parseFloat(c.compatibility_score ?? 0),
  }))
}
