/**
 * RELIANCE LAYER - Reliance Handshake Protocol
 * 
 * PHASE 3: Standard handshake flow for third-party systems
 */

import { createClient } from '@/lib/supabase/server'
import { getActivePolicies, checkPolicyRequirement } from './assertion-policy'
import { generateRelianceToken } from './reliance-token'
import type { AttestationSubjectType } from '@/lib/attestation/attestation-model'

export interface HandshakeRequest {
  organizationId: string
  subjectType: AttestationSubjectType
  subjectReference: string
  audience: string
}

export interface HandshakeResponse {
  requiresAttestation: boolean
  policyRequirements?: Array<{
    requirement: string
    enforcementMode: string
  }>
  attestationId?: string
  relianceToken?: string
  tokenExpiresAt?: string
}

/**
 * Process reliance handshake
 */
export async function processHandshake(
  request: HandshakeRequest
): Promise<HandshakeResponse> {
  const supabase = await createClient()

  // Step 1: Check if attestation is required
  const policies = await getActivePolicies(request.organizationId, {
    policyType: 'outbound',
    subjectType: request.subjectType,
  })

  if (policies.length === 0) {
    return {
      requiresAttestation: false,
    }
  }

  // Step 2: Check if attestation exists and meets requirements
  const checkResult = await checkPolicyRequirement(
    request.organizationId,
    request.subjectType,
    request.subjectReference,
    'outbound'
  )

  if (!checkResult.passed) {
    return {
      requiresAttestation: true,
      policyRequirements: policies.map(p => ({
        requirement: p.requirement,
        enforcementMode: p.enforcementMode,
      })),
    }
  }

  // Step 3: Generate reliance token
  if (checkResult.attestationId) {
    const { token, expiresAt } = await generateRelianceToken(
      request.organizationId,
      checkResult.attestationId,
      request.audience,
      10 // 10 minutes validity
    )

    return {
      requiresAttestation: true,
      policyRequirements: policies.map(p => ({
        requirement: p.requirement,
        enforcementMode: p.enforcementMode,
      })),
      attestationId: checkResult.attestationId,
      relianceToken: token,
      tokenExpiresAt: expiresAt.toISOString(),
    }
  }

  return {
    requiresAttestation: true,
    policyRequirements: policies.map(p => ({
      requirement: p.requirement,
      enforcementMode: p.enforcementMode,
    })),
  }
}

/**
 * Get required attestation requirements for operation
 */
export async function getAttestationRequirements(
  organizationId: string,
  subjectType: AttestationSubjectType
): Promise<Array<{
  requirement: string
  enforcementMode: string
  validityWindowSeconds?: number
}>> {
  const policies = await getActivePolicies(organizationId, {
    policyType: 'outbound',
    subjectType,
  })

  return policies.map(p => ({
    requirement: p.requirement,
    enforcementMode: p.enforcementMode,
    validityWindowSeconds: p.validityWindowSeconds,
  }))
}
