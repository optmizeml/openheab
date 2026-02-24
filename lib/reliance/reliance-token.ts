/**
 * RELIANCE LAYER - Reliance Tokens
 * 
 * PHASE 2: Short-lived JWT tokens for third-party verification
 */

import { createClient } from '@/lib/supabase/server'
import { getAttestation } from '@/lib/attestation/attestation-model'
import crypto from 'crypto'

const JWT_SECRET = process.env.RELIANCE_JWT_SECRET || process.env.JWT_SECRET || 'default-secret-change-in-production'

export interface RelianceTokenPayload {
  attestationId: string
  attestationHash: string
  organizationId: string
  organizationFingerprint: string
  audience: string
  issuedAt: number
  expiresAt: number
}

/**
 * Generate reliance token
 */
export async function generateRelianceToken(
  organizationId: string,
  attestationId: string,
  audience: string,
  validityMinutes: number = 5
): Promise<{ token: string; expiresAt: Date }> {
  const supabase = await createClient()

  // Get attestation
  const attestation = await getAttestation(attestationId)
  if (!attestation) {
    throw new Error('Attestation not found')
  }

  // Verify attestation belongs to organization
  if (attestation.organizationId !== organizationId) {
    throw new Error('Attestation does not belong to organization')
  }

  // Create attestation hash
  const attestationHash = crypto
    .createHash('sha256')
    .update(JSON.stringify({
      id: attestation.id,
      statement: attestation.statement,
      subjectType: attestation.subjectType,
      subjectReference: attestation.subjectReference,
      issuedAt: attestation.issuedAt.toISOString(),
    }))
    .digest('hex')
    .substring(0, 16)

  // Create organization fingerprint
  const organizationFingerprint = crypto
    .createHash('sha256')
    .update(organizationId)
    .digest('hex')
    .substring(0, 16)

  // Generate JWT (using crypto-based signing)
  const issuedAt = Math.floor(Date.now() / 1000)
  const expiresAt = issuedAt + (validityMinutes * 60)

  const payload: RelianceTokenPayload = {
    attestationId: attestation.id,
    attestationHash,
    organizationId,
    organizationFingerprint,
    audience,
    issuedAt,
    expiresAt,
  }

  // Create JWT manually (header.payload.signature)
  const header = {
    alg: 'HS256',
    typ: 'JWT',
  }

  const headerBase64 = Buffer.from(JSON.stringify(header)).toString('base64url')
  const payloadBase64 = Buffer.from(JSON.stringify(payload)).toString('base64url')
  const signature = crypto
    .createHmac('sha256', JWT_SECRET)
    .update(`${headerBase64}.${payloadBase64}`)
    .digest('base64url')

  const token = `${headerBase64}.${payloadBase64}.${signature}`

  // Create token hash for tracking
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex')

  // Store token record
  await supabase
    .from('reliance_tokens')
    .insert({
      organization_id: organizationId,
      attestation_id: attestationId,
      audience,
      token_hash: tokenHash,
      expires_at: new Date(expiresAt * 1000).toISOString(),
    })

  return {
    token,
    expiresAt: new Date(expiresAt * 1000),
  }
}

/**
 * Verify reliance token
 */
export async function verifyRelianceToken(token: string): Promise<{
  valid: boolean
  payload?: RelianceTokenPayload
  reason?: string
}> {
  try {
    // Parse JWT
    const parts = token.split('.')
    if (parts.length !== 3) {
      return {
        valid: false,
        reason: 'Invalid token format',
      }
    }

    const [headerBase64, payloadBase64, signature] = parts

    // Verify signature
    const expectedSignature = crypto
      .createHmac('sha256', JWT_SECRET)
      .update(`${headerBase64}.${payloadBase64}`)
      .digest('base64url')

    if (signature !== expectedSignature) {
      return {
        valid: false,
        reason: 'Invalid token signature',
      }
    }

    // Decode payload
    const payload = JSON.parse(
      Buffer.from(payloadBase64, 'base64url').toString('utf-8')
    ) as RelianceTokenPayload

    // Check expiration
    if (payload.expiresAt < Math.floor(Date.now() / 1000)) {
      return {
        valid: false,
        reason: 'Token expired',
      }
    }

    // Check if token is revoked
    const supabase = await createClient()
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex')

    const { data: tokenRecord } = await supabase
      .from('reliance_tokens')
      .select('revoked_at')
      .eq('token_hash', tokenHash)
      .single()

    if (tokenRecord?.revoked_at) {
      return {
        valid: false,
        reason: 'Token revoked',
      }
    }

    return {
      valid: true,
      payload,
    }
  } catch (error) {
    return {
      valid: false,
      reason: error instanceof Error ? error.message : 'Invalid token',
    }
  }
}

/**
 * Revoke reliance token
 */
export async function revokeRelianceToken(token: string): Promise<void> {
  const supabase = await createClient()
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex')

  await supabase
    .from('reliance_tokens')
    .update({ revoked_at: new Date().toISOString() })
    .eq('token_hash', tokenHash)
}
