/**
 * ATTESTATION & ENFORCEMENT LAYER - Attestation Model
 * 
 * PHASE 1: Core Attestation entity with cryptographic signatures
 */

import { createClient } from '@/lib/supabase/server'
import crypto from 'crypto'

export type AttestationSubjectType = 'invoice' | 'renewal' | 'refund' | 'ticket' | 'commitment' | 'guarantee'
export type AttestationStatus = 'valid' | 'expired' | 'revoked'

export interface Attestation {
  id: string
  organizationId: string
  protocolId?: string
  subjectType: AttestationSubjectType
  subjectReference: string
  statement: string
  confidenceLevel: number // 0-1
  verificationStrategies: string[]
  evidenceHashes: string[]
  issuedAt: Date
  expiresAt?: Date
  revocable: boolean
  revokedAt?: Date
  revocationReason?: string
  signature: string
  signingKeyId: string
  metadata: Record<string, any>
}

/**
 * Get or create signing key for organization
 */
async function getOrCreateSigningKey(organizationId: string): Promise<string> {
  const supabase = await createClient()

  // Get active key
  const { data: activeKey } = await supabase
    .from('attestation_signing_keys')
    .select('key_id')
    .eq('organization_id', organizationId)
    .eq('is_active', true)
    .single()

  if (activeKey) {
    return activeKey.key_id
  }

  // Create new key
  const keyId = `key_${organizationId}_${Date.now()}`
  const keyPair = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  })

  await supabase
    .from('attestation_signing_keys')
    .insert({
      organization_id: organizationId,
      key_type: 'rsa',
      public_key: keyPair.publicKey,
      private_key_encrypted: keyPair.privateKey, // In production, encrypt this
      key_id: keyId,
      is_active: true,
    })

  return keyId
}

/**
 * Sign attestation data
 */
async function signAttestation(
  organizationId: string,
  data: string
): Promise<{ signature: string; keyId: string }> {
  const supabase = await createClient()
  const keyId = await getOrCreateSigningKey(organizationId)

  // Get private key
  const { data: key } = await supabase
    .from('attestation_signing_keys')
    .select('private_key_encrypted')
    .eq('key_id', keyId)
    .single()

  if (!key) {
    throw new Error('Signing key not found')
  }

  // Sign data
  const sign = crypto.createSign('RSA-SHA256')
  sign.update(data)
  sign.end()
  const signature = sign.sign(key.private_key_encrypted, 'base64')

  return { signature, keyId }
}

/**
 * Create attestation
 */
export async function createAttestation(
  organizationId: string,
  attestation: {
    protocolId?: string
    subjectType: AttestationSubjectType
    subjectReference: string
    statement: string
    confidenceLevel?: number
    verificationStrategies?: string[]
    evidenceHashes?: string[]
    expiresAt?: Date
    revocable?: boolean
    metadata?: Record<string, any>
  }
): Promise<Attestation> {
  const supabase = await createClient()

  // Build attestation data for signing
  const attestationData = {
    organizationId,
    protocolId: attestation.protocolId,
    subjectType: attestation.subjectType,
    subjectReference: attestation.subjectReference,
    statement: attestation.statement,
    confidenceLevel: attestation.confidenceLevel || 1.0,
    verificationStrategies: attestation.verificationStrategies || [],
    evidenceHashes: attestation.evidenceHashes || [],
    issuedAt: new Date().toISOString(),
    expiresAt: attestation.expiresAt?.toISOString(),
  }

  const dataString = JSON.stringify(attestationData)
  const { signature, keyId } = await signAttestation(organizationId, dataString)

  // Create attestation record
  const { data, error } = await supabase
    .from('attestations')
    .insert({
      organization_id: organizationId,
      protocol_id: attestation.protocolId,
      subject_type: attestation.subjectType,
      subject_reference: attestation.subjectReference,
      statement: attestation.statement,
      confidence_level: attestation.confidenceLevel || 1.0,
      verification_strategies: attestation.verificationStrategies || [],
      evidence_hashes: attestation.evidenceHashes || [],
      expires_at: attestation.expiresAt?.toISOString(),
      revocable: attestation.revocable !== false,
      signature,
      signing_key_id: keyId,
      metadata: attestation.metadata || {},
    })
    .select()
    .single()

  if (error) {
    throw new Error(`Failed to create attestation: ${error.message}`)
  }

  try {
    const { appendEvidenceLedgerEntry } = await import('@/lib/rrl/evidence-ledger')
    await appendEvidenceLedgerEntry({
      organizationId,
      recordType: 'attestation',
      referenceId: (data as any).id,
      payload: { subject_type: attestation.subjectType, subject_reference: attestation.subjectReference, statement: attestation.statement },
    })
  } catch (e) {
    console.warn('[RRL] evidence ledger attestation append failed', e)
  }

  return mapToAttestation(data)
}

/**
 * Get attestation by ID
 */
export async function getAttestation(attestationId: string): Promise<Attestation | null> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('attestations')
    .select('*')
    .eq('id', attestationId)
    .single()

  if (error) {
    if (error.code === 'PGRST116') {
      return null
    }
    throw new Error(`Failed to get attestation: ${error.message}`)
  }

  return mapToAttestation(data)
}

/**
 * Revoke attestation
 */
export async function revokeAttestation(
  attestationId: string,
  reason: string,
  revokedByUserId?: string
): Promise<void> {
  const supabase = await createClient()

  // Get organization ID before updating
  const { data: attestation } = await supabase
    .from('attestations')
    .select('organization_id')
    .eq('id', attestationId)
    .single()

  // Update attestation
  await supabase
    .from('attestations')
    .update({
      revoked_at: new Date().toISOString(),
      revocation_reason: reason,
    })
    .eq('id', attestationId)

  // Record revocation
  await supabase
    .from('attestation_revocations')
    .insert({
      attestation_id: attestationId,
      revocation_reason: reason,
      revoked_by_user_id: revokedByUserId,
    })

  // Broadcast revocation to stream
  if (attestation) {
    try {
      const { broadcastRevocation } = await import('@/lib/reliance/revocation-stream')
      await broadcastRevocation(attestationId, reason, attestation.organization_id)
    } catch (error) {
      console.warn('Failed to broadcast revocation:', error)
    }
  }
}

/**
 * Verify attestation signature
 */
export async function verifyAttestationSignature(attestation: Attestation): Promise<boolean> {
  const supabase = await createClient()

  // Get public key
  const { data: key } = await supabase
    .from('attestation_signing_keys')
    .select('public_key')
    .eq('key_id', attestation.signingKeyId)
    .single()

  if (!key) {
    return false
  }

  // Rebuild attestation data
  const attestationData = {
    organizationId: attestation.organizationId,
    protocolId: attestation.protocolId,
    subjectType: attestation.subjectType,
    subjectReference: attestation.subjectReference,
    statement: attestation.statement,
    confidenceLevel: attestation.confidenceLevel,
    verificationStrategies: attestation.verificationStrategies,
    evidenceHashes: attestation.evidenceHashes,
    issuedAt: attestation.issuedAt.toISOString(),
    expiresAt: attestation.expiresAt?.toISOString(),
  }

  const dataString = JSON.stringify(attestationData)

  // Verify signature
  try {
    const verify = crypto.createVerify('RSA-SHA256')
    verify.update(dataString)
    verify.end()
    return verify.verify(key.public_key, attestation.signature, 'base64')
  } catch (error) {
    return false
  }
}

/**
 * Get attestation status
 */
export function getAttestationStatus(attestation: Attestation): AttestationStatus {
  if (attestation.revokedAt) {
    return 'revoked'
  }
  if (attestation.expiresAt && attestation.expiresAt < new Date()) {
    return 'expired'
  }
  return 'valid'
}

// Helper functions

function mapToAttestation(row: any): Attestation {
  return {
    id: row.id,
    organizationId: row.organization_id,
    protocolId: row.protocol_id,
    subjectType: row.subject_type,
    subjectReference: row.subject_reference,
    statement: row.statement,
    confidenceLevel: parseFloat(row.confidence_level),
    verificationStrategies: row.verification_strategies || [],
    evidenceHashes: row.evidence_hashes || [],
    issuedAt: new Date(row.issued_at),
    expiresAt: row.expires_at ? new Date(row.expires_at) : undefined,
    revocable: row.revocable,
    revokedAt: row.revoked_at ? new Date(row.revoked_at) : undefined,
    revocationReason: row.revocation_reason,
    signature: row.signature,
    signingKeyId: row.signing_key_id,
    metadata: row.metadata || {},
  }
}
