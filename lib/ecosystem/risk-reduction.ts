/**
 * ECOSYSTEM CONVERSION LAYER - Risk Reduction Scores
 * 
 * PHASE 1: Calculate expected risk reduction for counterparties
 */

import { createClient } from '@/lib/supabase/server'
import { getAttestation, getAttestationStatus } from '@/lib/attestation/attestation-model'
import { getTrustTier } from './trust-tiers'

export type ReliabilityTier = 'trusted' | 'normal' | 'unknown'

export interface CounterpartyRiskProfile {
  systemName: string
  historicalAttestationAccuracy: number // 0-100
  reversalRate: number // 0-100
  incidentCorrelationRate: number // 0-100
  reliabilityTier: ReliabilityTier
  totalAttestationsAccepted: number
  successfulAttestations: number
  reversedAttestations: number
  incidentsCorrelated: number
}

export interface RiskReductionResult {
  riskReductionPercentage: number
  baseRisk: number
  reducedRisk: number
  confidence: number
  factors: string[]
}

/**
 * Calculate risk reduction for accepting request with ExecutionOS attestation
 */
export async function calculateRiskReduction(
  organizationId: string,
  attestationId: string,
  counterpartySystem?: string
): Promise<RiskReductionResult> {
  const supabase = await createClient()

  // Get attestation
  const attestation = await getAttestation(attestationId)
  if (!attestation) {
    throw new Error('Attestation not found')
  }

  // Get organization trust tier
  const trustTier = await getTrustTier(organizationId)

  // Base risk factors
  const factors: string[] = []
  let riskReduction = 0

  // Factor 1: Attestation validity
  const status = getAttestationStatus(attestation)
  if (status === 'valid') {
    riskReduction += 30
    factors.push('Valid attestation (-30% risk)')
  } else {
    factors.push(`Invalid attestation status: ${status}`)
    return {
      riskReductionPercentage: 0,
      baseRisk: 100,
      reducedRisk: 100,
      confidence: 0,
      factors,
    }
  }

  // Factor 2: Organization trust tier
  if (trustTier.trustTier === 'trusted') {
    riskReduction += 40
    factors.push('Trusted organization tier (-40% risk)')
  } else if (trustTier.trustTier === 'normal') {
    riskReduction += 20
    factors.push('Normal organization tier (-20% risk)')
  } else {
    factors.push('Unknown organization tier (no additional reduction)')
  }

  // Factor 3: Attestation confidence level
  if (attestation.confidenceLevel >= 0.9) {
    riskReduction += 15
    factors.push('High confidence attestation (-15% risk)')
  } else if (attestation.confidenceLevel >= 0.7) {
    riskReduction += 10
    factors.push('Medium confidence attestation (-10% risk)')
  }

  // Factor 4: Protocol compliance
  if (attestation.protocolId) {
    const { data: compliance } = await supabase
      .from('protocol_compliance_reports')
      .select('status')
      .eq('organization_id', organizationId)
      .eq('protocol_spec_id', attestation.protocolId)
      .single()

    if (compliance?.status === 'compliant') {
      riskReduction += 10
      factors.push('Protocol compliant (-10% risk)')
    }
  }

  // Factor 5: Counterparty historical accuracy (if system provided)
  if (counterpartySystem) {
    const profile = await getOrCreateRiskProfile(counterpartySystem)
    if (profile.historicalAttestationAccuracy > 95) {
      riskReduction += 5
      factors.push(`High historical accuracy for ${counterpartySystem} (-5% risk)`)
    }
  }

  // Cap at 100% reduction
  riskReduction = Math.min(riskReduction, 100)

  // Base risk assumed to be 100% (full operational risk)
  const baseRisk = 100
  const reducedRisk = baseRisk - riskReduction
  const confidence = Math.min(attestation.confidenceLevel * 0.9 + (trustTier.reliabilityScore / 100) * 0.1, 1)

  return {
    riskReductionPercentage: riskReduction,
    baseRisk,
    reducedRisk,
    confidence,
    factors,
  }
}

/**
 * Get or create risk profile for counterparty system
 */
export async function getOrCreateRiskProfile(systemName: string): Promise<CounterpartyRiskProfile> {
  const supabase = await createClient()

  const { data: existing } = await supabase
    .from('counterparty_risk_profiles')
    .select('*')
    .eq('system_name', systemName)
    .single()

  if (existing) {
    return mapToRiskProfile(existing)
  }

  // Create new profile
  const { data: created } = await supabase
    .from('counterparty_risk_profiles')
    .insert({
      system_name: systemName,
      historical_attestation_accuracy: 100.0,
      reversal_rate: 0.0,
      incident_correlation_rate: 0.0,
      reliability_tier: 'unknown',
    })
    .select()
    .single()

  return mapToRiskProfile(created!)
}

/**
 * Record attestation outcome for risk profile update
 */
export async function recordAttestationOutcome(
  attestationId: string,
  counterpartySystem: string,
  outcome: 'successful' | 'reversed' | 'incident_correlated'
): Promise<void> {
  const supabase = await createClient()

  // Record outcome
  await supabase
    .from('attestation_outcomes')
    .insert({
      attestation_id: attestationId,
      counterparty_system: counterpartySystem,
      outcome,
      outcome_recorded_at: new Date().toISOString(),
    })

  // Update risk profile
  const profile = await getOrCreateRiskProfile(counterpartySystem)

  const updates: any = {
    total_attestations_accepted: profile.totalAttestationsAccepted + 1,
  }

  if (outcome === 'successful') {
    updates.successful_attestations = profile.successfulAttestations + 1
  } else if (outcome === 'reversed') {
    updates.reversed_attestations = profile.reversedAttestations + 1
  } else if (outcome === 'incident_correlated') {
    updates.incidents_correlated = profile.incidentsCorrelated + 1
  }

  // Recalculate metrics
  const total = updates.total_attestations_accepted
  updates.historical_attestation_accuracy = total > 0
    ? ((updates.successful_attestations || profile.successfulAttestations) / total) * 100
    : 100.0

  updates.reversal_rate = total > 0
    ? ((updates.reversed_attestations || profile.reversedAttestations) / total) * 100
    : 0.0

  updates.incident_correlation_rate = total > 0
    ? ((updates.incidents_correlated || profile.incidentsCorrelated) / total) * 100
    : 0.0

  // Update reliability tier
  if (updates.historical_attestation_accuracy >= 98 && updates.reversal_rate < 2) {
    updates.reliability_tier = 'trusted'
  } else if (updates.historical_attestation_accuracy >= 90 && updates.reversal_rate < 5) {
    updates.reliability_tier = 'normal'
  } else {
    updates.reliability_tier = 'unknown'
  }

  await supabase
    .from('counterparty_risk_profiles')
    .update(updates)
    .eq('system_name', counterpartySystem)
}

// Helper functions

function mapToRiskProfile(row: any): CounterpartyRiskProfile {
  return {
    systemName: row.system_name,
    historicalAttestationAccuracy: parseFloat(row.historical_attestation_accuracy),
    reversalRate: parseFloat(row.reversal_rate),
    incidentCorrelationRate: parseFloat(row.incident_correlation_rate),
    reliabilityTier: row.reliability_tier,
    totalAttestationsAccepted: row.total_attestations_accepted,
    successfulAttestations: row.successful_attestations,
    reversedAttestations: row.reversed_attestations,
    incidentsCorrelated: row.incidents_correlated,
  }
}
