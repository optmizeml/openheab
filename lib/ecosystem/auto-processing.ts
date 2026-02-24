/**
 * ECOSYSTEM CONVERSION LAYER - Safe Auto-Processing Mode
 * 
 * PHASE 5: Skip manual review for trusted attestations
 */

import { createClient } from '@/lib/supabase/server'
import { getAttestation, getAttestationStatus, verifyAttestationSignature } from '@/lib/attestation/attestation-model'
import { getTrustTier } from './trust-tiers'
import { getResponseCodeDetails } from './response-codes'

export interface AutoProcessingDecision {
  canAutoProcess: boolean
  skipManualReview: boolean
  skipConfirmationEmails: boolean
  skipHumanApprovalQueue: boolean
  reason: string
  responseCode: string
  confidence: number
}

/**
 * Determine if request can be auto-processed
 */
export async function canAutoProcess(
  organizationId: string,
  attestationId: string
): Promise<AutoProcessingDecision> {
  const supabase = await createClient()

  // Get attestation
  const attestation = await getAttestation(attestationId)
  if (!attestation) {
    return {
      canAutoProcess: false,
      skipManualReview: false,
      skipConfirmationEmails: false,
      skipHumanApprovalQueue: false,
      reason: 'Attestation not found',
      responseCode: 'EOV-500',
      confidence: 0,
    }
  }

  // Verify attestation belongs to organization
  if (attestation.organizationId !== organizationId) {
    return {
      canAutoProcess: false,
      skipManualReview: false,
      skipConfirmationEmails: false,
      skipHumanApprovalQueue: false,
      reason: 'Attestation does not belong to organization',
      responseCode: 'EOV-500',
      confidence: 0,
    }
  }

  // Verify signature
  const signatureValid = await verifyAttestationSignature(attestation)
  if (!signatureValid) {
    return {
      canAutoProcess: false,
      skipManualReview: false,
      skipConfirmationEmails: false,
      skipHumanApprovalQueue: false,
      reason: 'Invalid attestation signature',
      responseCode: 'EOV-500',
      confidence: 0,
    }
  }

  // Check attestation status
  const status = getAttestationStatus(attestation)
  if (status !== 'valid') {
    return {
      canAutoProcess: false,
      skipManualReview: false,
      skipConfirmationEmails: false,
      skipHumanApprovalQueue: false,
      reason: `Attestation status: ${status}`,
      responseCode: status === 'revoked' ? 'EOV-500' : 'EOV-400',
      confidence: 0,
    }
  }

  // Get organization trust tier
  const trustTier = await getTrustTier(organizationId)

  // Check if tier is trusted
  if (trustTier.trustTier === 'trusted' && attestation.confidenceLevel >= 0.9) {
    return {
      canAutoProcess: true,
      skipManualReview: true,
      skipConfirmationEmails: true,
      skipHumanApprovalQueue: true,
      reason: 'Trusted organization with high confidence attestation',
      responseCode: 'EOV-100',
      confidence: attestation.confidenceLevel,
    }
  }

  // Check if tier is normal with high confidence
  if (trustTier.trustTier === 'normal' && attestation.confidenceLevel >= 0.95) {
    return {
      canAutoProcess: true,
      skipManualReview: true,
      skipConfirmationEmails: false, // Still send confirmation
      skipHumanApprovalQueue: true,
      reason: 'Normal organization with very high confidence attestation',
      responseCode: 'EOV-100',
      confidence: attestation.confidenceLevel,
    }
  }

  // Default: require review
  return {
    canAutoProcess: false,
    skipManualReview: false,
    skipConfirmationEmails: false,
    skipHumanApprovalQueue: false,
    reason: `Organization tier: ${trustTier.trustTier}, confidence: ${attestation.confidenceLevel}`,
    responseCode: 'EOV-400',
    confidence: attestation.confidenceLevel,
  }
}
