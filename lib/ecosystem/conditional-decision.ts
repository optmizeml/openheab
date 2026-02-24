/**
 * ECOSYSTEM CONVERSION LAYER - Conditional Acceptance Mode
 * 
 * PHASE 2: API for vendors to auto-approve verified actions
 */

import { createClient } from '@/lib/supabase/server'
import { getAttestation, getAttestationStatus, verifyAttestationSignature } from '@/lib/attestation/attestation-model'
import { calculateRiskReduction } from './risk-reduction'
import { getTrustTier } from './trust-tiers'
import * as crypto from 'crypto'

export type ConditionalDecision = 'approve' | 'review' | 'reject'

export interface ConditionalDecisionRequest {
  actionType: string
  attestationId: string
  organizationFingerprint: string
  counterpartySystem?: string
}

export interface ConditionalDecisionResponse {
  decision: ConditionalDecision
  confidence: number
  recommendedHandling: string
  riskReductionPercentage: number
  responseCode: string
  reason?: string
}

/**
 * Make conditional decision for vendor
 */
export async function makeConditionalDecision(
  request: ConditionalDecisionRequest
): Promise<ConditionalDecisionResponse> {
  const supabase = await createClient()

  // Get attestation
  const attestation = await getAttestation(request.attestationId)
  if (!attestation) {
    return {
      decision: 'reject',
      confidence: 0,
      recommendedHandling: 'Reject - attestation not found',
      riskReductionPercentage: 0,
      responseCode: 'EOV-500',
      reason: 'Attestation not found',
    }
  }

  // Verify organization fingerprint matches
  const expectedFingerprint = crypto
    .createHash('sha256')
    .update(attestation.organizationId)
    .digest('hex')
    .substring(0, 16)

  if (request.organizationFingerprint !== expectedFingerprint) {
    return {
      decision: 'reject',
      confidence: 0,
      recommendedHandling: 'Reject - organization fingerprint mismatch',
      riskReductionPercentage: 0,
      responseCode: 'EOV-500',
      reason: 'Organization fingerprint mismatch',
    }
  }

  // Verify attestation signature
  const signatureValid = await verifyAttestationSignature(attestation)
  if (!signatureValid) {
    return {
      decision: 'reject',
      confidence: 0,
      recommendedHandling: 'Reject - invalid signature',
      riskReductionPercentage: 0,
      responseCode: 'EOV-500',
      reason: 'Invalid attestation signature',
    }
  }

  // Check attestation status
  const status = getAttestationStatus(attestation)
  if (status === 'revoked') {
    return {
      decision: 'reject',
      confidence: 0,
      recommendedHandling: 'Reject - attestation revoked',
      riskReductionPercentage: 0,
      responseCode: 'EOV-500',
      reason: 'Attestation has been revoked',
    }
  }

  if (status === 'expired') {
    return {
      decision: 'review',
      confidence: 0.5,
      recommendedHandling: 'Review - attestation expired',
      riskReductionPercentage: 0,
      responseCode: 'EOV-400',
      reason: 'Attestation has expired',
    }
  }

  // Get organization trust tier
  const trustTier = await getTrustTier(attestation.organizationId)

  // Calculate risk reduction
  const riskReduction = await calculateRiskReduction(
    attestation.organizationId,
    request.attestationId,
    request.counterpartySystem
  )

  // Network trust boost: multiple trusted systems relying on same attestation increases confidence
  let networkBoost = 0
  try {
    const { calculateNetworkTrustBoost } = await import('@/lib/propagation/network-trust')
    const { data: trustedRows } = await supabase
      .from('counterparty_risk_profiles')
      .select('system_name')
      .eq('reliability_tier', 'trusted')
    const trustedSystems = (trustedRows ?? []).map((r: any) => r.system_name)
    const boostResult = await calculateNetworkTrustBoost(request.attestationId, trustedSystems)
    networkBoost = boostResult.boost
  } catch {
    // ignore
  }

  // Make decision based on trust tier and risk reduction
  let decision: ConditionalDecision
  let confidence: number
  let recommendedHandling: string
  let responseCode: string

  if (trustTier.trustTier === 'trusted' && riskReduction.riskReductionPercentage >= 70) {
    decision = 'approve'
    confidence = Math.min(
      attestation.confidenceLevel * 0.9 + (trustTier.reliabilityScore / 100) * 0.1 + networkBoost,
      1
    )
    recommendedHandling = 'Auto-approve - trusted organization with high risk reduction'
    responseCode = getResponseCodeForSubjectType(attestation.subjectType, 'fulfillment')
  } else if (trustTier.trustTier === 'normal' && riskReduction.riskReductionPercentage >= 50) {
    decision = 'approve'
    confidence = Math.min(
      attestation.confidenceLevel * 0.8 + (trustTier.reliabilityScore / 100) * 0.2 + networkBoost,
      0.9
    )
    recommendedHandling = 'Auto-approve - normal organization with moderate risk reduction'
    responseCode = getResponseCodeForSubjectType(attestation.subjectType, 'fulfillment')
  } else if (riskReduction.riskReductionPercentage >= 30) {
    decision = 'review'
    confidence = Math.min(attestation.confidenceLevel * 0.7 + networkBoost, 1)
    recommendedHandling = 'Review recommended - moderate risk reduction'
    responseCode = 'EOV-400'
  } else {
    decision = 'review'
    confidence = Math.min(attestation.confidenceLevel * 0.5 + networkBoost, 1)
    recommendedHandling = 'Manual review required - low risk reduction'
    responseCode = 'EOV-400'
  }

  // Record decision
  await supabase
    .from('conditional_decisions')
    .insert({
      organization_id: attestation.organizationId,
      system_name: request.counterpartySystem || 'unknown',
      action_type: request.actionType,
      attestation_id: request.attestationId,
      organization_fingerprint: request.organizationFingerprint,
      decision,
      confidence,
      recommended_handling: recommendedHandling,
      risk_reduction_percentage: riskReduction.riskReductionPercentage,
    })

  return {
    decision,
    confidence,
    recommendedHandling,
    riskReductionPercentage: riskReduction.riskReductionPercentage,
    responseCode,
  }
}

/**
 * Get response code for subject type
 */
function getResponseCodeForSubjectType(
  subjectType: string,
  outcome: 'fulfillment' | 'cancellation' | 'non_occurrence'
): string {
  const codeMap: Record<string, Record<string, string>> = {
    invoice: {
      fulfillment: 'EOV-100',
      cancellation: 'EOV-200',
      non_occurrence: 'EOV-300',
    },
    renewal: {
      fulfillment: 'EOV-100',
      cancellation: 'EOV-200',
      non_occurrence: 'EOV-300',
    },
    refund: {
      fulfillment: 'EOV-100',
      cancellation: 'EOV-200',
      non_occurrence: 'EOV-300',
    },
    ticket: {
      fulfillment: 'EOV-100',
      cancellation: 'EOV-200',
      non_occurrence: 'EOV-300',
    },
    commitment: {
      fulfillment: 'EOV-100',
      cancellation: 'EOV-200',
      non_occurrence: 'EOV-300',
    },
    guarantee: {
      fulfillment: 'EOV-100',
      cancellation: 'EOV-200',
      non_occurrence: 'EOV-300',
    },
  }

  return codeMap[subjectType]?.[outcome] || 'EOV-100'
}
