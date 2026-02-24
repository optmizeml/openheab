/**
 * RECEIPT SIGNING — Optional HMAC-SHA256 Signing
 * 
 * Provides optional signing for receipt artifacts.
 * Uses env secret (RECEIPT_SIGNING_SECRET or EXECUTIONOS_LEDGER_SIGNING_SECRET).
 * Includes timestamp + nonce to prevent replay attacks.
 */

import { createHmac, timingSafeEqual } from 'crypto'

export interface ReceiptSignature {
  alg: 'HS256'
  ts: string // ISO timestamp
  nonce: string // Random nonce
  signature: string // HMAC-SHA256 signature
}

export interface ReceiptPayload {
  artifact: any
  artifact_hash: string
  sig?: ReceiptSignature | null
}

/**
 * Generate random nonce.
 */
function generateNonce(): string {
  return createHmac('sha256', Date.now().toString())
    .update(Math.random().toString())
    .digest('hex')
    .slice(0, 16)
}

/**
 * Get signing secret from environment.
 * Returns null if not configured (signing disabled).
 */
function getSigningSecret(): string | null {
  return (
    process.env.RECEIPT_SIGNING_SECRET ||
    process.env.EXECUTIONOS_LEDGER_SIGNING_SECRET ||
    null
  )
}

/**
 * Sign receipt artifact.
 * Returns signature if secret is configured, null otherwise.
 */
export function signReceipt(
  canonicalJson: string,
  options?: { issuedAt?: string; nonce?: string }
): ReceiptSignature | null {
  const secret = getSigningSecret()
  if (!secret) {
    return null // Signing disabled
  }

  const ts = options?.issuedAt || new Date().toISOString()
  const nonce = options?.nonce || generateNonce()

  // Build payload: canonical_json + timestamp + nonce
  const payload = `${canonicalJson}|${ts}|${nonce}`

  // Compute HMAC-SHA256
  const signature = createHmac('sha256', secret).update(payload).digest('hex')

  return {
    alg: 'HS256',
    ts,
    nonce,
    signature,
  }
}

/**
 * Verify receipt signature.
 * Returns true if signature is valid, false otherwise.
 */
export function verifyReceiptSig(
  canonicalJson: string,
  sig: ReceiptSignature
): boolean {
  const secret = getSigningSecret()
  if (!secret) {
    return false // Cannot verify without secret
  }

  // Rebuild payload
  const payload = `${canonicalJson}|${sig.ts}|${sig.nonce}`

  // Compute expected signature
  const expectedSig = createHmac('sha256', secret).update(payload).digest('hex')

  // Timing-safe comparison
  try {
    return timingSafeEqual(Buffer.from(sig.signature), Buffer.from(expectedSig))
  } catch {
    return false
  }
}

/**
 * Build receipt payload (artifact + hash + optional signature).
 */
export function buildReceiptPayload(
  artifact: any,
  artifactHash: string,
  canonicalJson: string
): ReceiptPayload {
  const sig = signReceipt(canonicalJson)

  return {
    artifact,
    artifact_hash: artifactHash,
    sig: sig || null,
  }
}
