/**
 * RELIANCE LAYER - Challenge Mode
 * 
 * PHASE 4: Allow external systems to challenge state
 */

import { createClient } from '@/lib/supabase/server'
import { getAttestation, getAttestationStatus, verifyAttestationSignature } from '@/lib/attestation/attestation-model'
import type { AttestationSubjectType } from '@/lib/attestation/attestation-model'

export type ChallengeType = 
  | 'prove_invoice'
  | 'prove_renewal'
  | 'prove_refund'
  | 'prove_ticket'
  | 'prove_commitment'
  | 'prove_guarantee'

export interface ChallengeRequest {
  organizationId: string
  challengerSystem: string
  challengeType: ChallengeType
  challengeQuery: Record<string, any>
}

export interface ChallengeResponse {
  found: boolean
  attestationId?: string
  statement?: string
  status?: 'valid' | 'expired' | 'revoked'
  signatureValid?: boolean
  issuedAt?: string
  expiresAt?: string
  evidenceHashes?: string[]
}

/**
 * Process challenge request
 */
export async function processChallenge(
  request: ChallengeRequest
): Promise<ChallengeResponse> {
  const supabase = await createClient()

  // Map challenge type to subject type
  const subjectTypeMap: Record<ChallengeType, AttestationSubjectType> = {
    prove_invoice: 'invoice',
    prove_renewal: 'renewal',
    prove_refund: 'refund',
    prove_ticket: 'ticket',
    prove_commitment: 'commitment',
    prove_guarantee: 'guarantee',
  }

  const subjectType = subjectTypeMap[request.challengeType]

  // Build query based on challenge type
  let query = supabase
    .from('attestations')
    .select('*')
    .eq('organization_id', request.organizationId)
    .eq('subject_type', subjectType)
    .is('revoked_at', null)
    .order('issued_at', { ascending: false })

  // Apply challenge-specific filters
  if (request.challengeType === 'prove_invoice' && request.challengeQuery.month) {
    // Filter by month in metadata or subject reference
    query = query.or(`metadata->>month.eq.${request.challengeQuery.month},subject_reference.ilike.%${request.challengeQuery.month}%`)
  }
  if (request.challengeQuery.vendor) {
    query = query.or(`metadata->>domain.eq.${request.challengeQuery.vendor},subject_reference.ilike.%${request.challengeQuery.vendor}%`)
  }

  const { data: attestations } = await query.limit(1)

  if (!attestations || attestations.length === 0) {
    // Record challenge
    await supabase
      .from('reliance_challenges')
      .insert({
        organization_id: request.organizationId,
        challenger_system: request.challengerSystem,
        challenge_type: request.challengeType,
        challenge_query: request.challengeQuery,
        response_status: 'not_found',
        responded_at: new Date().toISOString(),
      })

    return {
      found: false,
    }
  }

  const attestation = attestations[0]
  const mapped = await getAttestation(attestation.id)

  if (!mapped) {
    return {
      found: false,
    }
  }

  // Verify signature
  const signatureValid = await verifyAttestationSignature(mapped)
  const status = getAttestationStatus(mapped)

  // Record challenge
  await supabase
    .from('reliance_challenges')
    .insert({
      organization_id: request.organizationId,
      challenger_system: request.challengerSystem,
      challenge_type: request.challengeType,
      challenge_query: request.challengeQuery,
      attestation_id: attestation.id,
      response_status: status === 'valid' ? 'found' : status,
      responded_at: new Date().toISOString(),
    })

  return {
    found: true,
    attestationId: attestation.id,
    statement: attestation.statement,
    status: status === 'valid' ? 'valid' : status === 'expired' ? 'expired' : 'revoked',
    signatureValid,
    issuedAt: attestation.issued_at,
    expiresAt: attestation.expires_at,
    evidenceHashes: attestation.evidence_hashes || [],
  }
}
