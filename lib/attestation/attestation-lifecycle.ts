/**
 * ATTESTATION & ENFORCEMENT LAYER - Attestation Lifecycle
 * 
 * PHASE 5: Manage attestation lifecycle
 */

import { createClient } from '@/lib/supabase/server'
import { createAttestation, revokeAttestation } from './attestation-model'
import { notifyAttestationEvent } from './webhook-delivery'
import { createEnforcementConfirmation, generateStructuredConfirmation } from './enforcement-confirmation'
import { broadcastRevocation } from '@/lib/reliance/revocation-stream'

/**
 * Issue attestation for guarantee success
 */
export async function issueAttestationForGuarantee(
  organizationId: string,
  guaranteeId: string,
  guaranteeType: string
): Promise<string> {
  const attestation = await createAttestation(organizationId, {
    subjectType: 'guarantee',
    subjectReference: guaranteeId,
    statement: `Guarantee "${guaranteeType}" has been successfully maintained`,
    confidenceLevel: 1.0,
    verificationStrategies: ['guarantee_maintenance_log', 'commitment_fulfillment'],
    expiresAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000), // 90 days
    revocable: true,
    metadata: {
      guarantee_type: guaranteeType,
    },
  })

  // Notify webhook subscribers
  await notifyAttestationEvent(organizationId, 'attestation.issued', {
    attestationId: attestation.id,
    subjectType: 'guarantee',
    subjectReference: guaranteeId,
  })

  return attestation.id
}

/**
 * Issue attestation for commitment fulfillment
 */
export async function issueAttestationForCommitment(
  organizationId: string,
  commitmentId: string,
  commitmentTitle: string
): Promise<string> {
  const attestation = await createAttestation(organizationId, {
    subjectType: 'commitment',
    subjectReference: commitmentId,
    statement: `Commitment "${commitmentTitle}" has been fulfilled`,
    confidenceLevel: 1.0,
    verificationStrategies: ['commitment_occurrence', 'proof_anchor'],
    expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days
    revocable: true,
    metadata: {
      commitment_title: commitmentTitle,
    },
  })

  // Create enforcement confirmation
  const structuredData = generateStructuredConfirmation(attestation, 'commitment_fulfilled_confirmed')
  await createEnforcementConfirmation(organizationId, attestation.id, {
    confirmationType: 'commitment_fulfilled_confirmed',
    structuredData,
  })

  return attestation.id
}

/**
 * Revoke attestation on contradiction
 */
export async function revokeAttestationOnContradiction(
  attestationId: string,
  contradictionReason: string,
  counterpartySystem?: string
): Promise<void> {
  await revokeAttestation(attestationId, `Contradiction: ${contradictionReason}`)

  // Get attestation to notify
  const supabase = await createClient()
  const { data: attestation } = await supabase
    .from('attestations')
    .select('organization_id')
    .eq('id', attestationId)
    .single()

  if (attestation) {
    await notifyAttestationEvent(attestation.organization_id, 'attestation.revoked', {
      attestationId,
      reason: contradictionReason,
    })

    // Broadcast revocation to stream
    await broadcastRevocation(attestationId, contradictionReason, attestation.organization_id)

    // ECOSYSTEM CONVERSION: Create remediation flow if counterparty system provided
    if (counterpartySystem) {
      try {
        const { detectContradiction } = await import('@/lib/ecosystem/remediation-flow')
        await detectContradiction(
          attestation.organization_id,
          attestationId,
          counterpartySystem,
          contradictionReason
        )
      } catch (error) {
        console.warn('Failed to create remediation flow:', error)
      }
    }
  }
}

/**
 * Replace attestation (supersedes previous)
 */
export async function replaceAttestation(
  organizationId: string,
  previousAttestationId: string,
  newAttestation: {
    subjectType: 'invoice' | 'renewal' | 'refund' | 'ticket' | 'commitment' | 'guarantee'
    subjectReference: string
    statement: string
    confidenceLevel?: number
    verificationStrategies?: string[]
    evidenceHashes?: string[]
  }
): Promise<string> {
  // Revoke previous attestation
  await revokeAttestation(previousAttestationId, 'Superseded by new attestation')

  // Create new attestation
  const newAttestationId = await createAttestation(organizationId, {
    ...newAttestation,
    expiresAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
    revocable: true,
    metadata: {
      supersedes: previousAttestationId,
    },
  }).then(a => a.id)

  return newAttestationId
}

/**
 * Check and expire old attestations
 */
export async function expireOldAttestations(): Promise<void> {
  const supabase = await createClient()

  // Get expired attestations
  const { data: expired } = await supabase
    .from('attestations')
    .select('id, organization_id')
    .not('expires_at', 'is', null)
    .lt('expires_at', new Date().toISOString())
    .is('revoked_at', null)

  for (const attestation of expired || []) {
    // Notify expiration (would be handled by status check in verification endpoint)
    await notifyAttestationEvent(attestation.organization_id, 'attestation.revoked', {
      attestationId: attestation.id,
      reason: 'Expired',
    })
  }
}
