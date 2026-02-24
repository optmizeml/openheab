/**
 * ZERO-TOUCH CONNECTORS — OAuth state HMAC signing
 * State token: HMAC(orgId|provider|nonce|issuedAt|returnTo) with 10-min TTL.
 */

import { createHmac, randomBytes, timingSafeEqual } from 'crypto'

const STATE_TTL_MS = 10 * 60 * 1000
const HMAC_ALG = 'sha256'

function getSecret(): string {
  const secret = process.env.CONNECTOR_OAUTH_STATE_SECRET || process.env.SECRETS_MASTER_KEY
  if (!secret || secret.length < 16) {
    throw new Error('CONNECTOR_OAUTH_STATE_SECRET or SECRETS_MASTER_KEY required (min 16 chars)')
  }
  return secret
}

export interface StatePayload {
  orgId: string
  provider: string
  nonce: string
  issuedAt: number
  returnTo: string
}

/**
 * Sign state payload and return base64url token (payload.signature).
 */
export function signState(payload: Omit<StatePayload, 'nonce' | 'issuedAt'>): string {
  const nonce = randomBytes(16).toString('hex')
  const issuedAt = Date.now()
  const payloadStr = [payload.orgId, payload.provider, nonce, issuedAt, payload.returnTo].join('|')
  const secret = getSecret()
  const sig = createHmac(HMAC_ALG, secret).update(payloadStr).digest('base64url')
  const token = Buffer.from(JSON.stringify({ payloadStr, sig }), 'utf8').toString('base64url')
  return token
}

/**
 * Verify state token and TTL; return payload or null.
 */
export function verifyState(token: string): StatePayload | null {
  try {
    const decoded = JSON.parse(Buffer.from(token, 'base64url').toString('utf8'))
    const { payloadStr, sig } = decoded
    const secret = getSecret()
    const expected = createHmac(HMAC_ALG, secret).update(payloadStr).digest('base64url')
    if (sig.length !== expected.length || !timingSafeEqual(Buffer.from(sig, 'utf8'), Buffer.from(expected, 'utf8'))) {
      return null
    }
    const [orgId, provider, nonce, issuedAtStr, returnTo] = payloadStr.split('|')
    const issuedAt = Number(issuedAtStr)
    if (Number.isNaN(issuedAt) || Date.now() - issuedAt > STATE_TTL_MS) {
      return null
    }
    return { orgId, provider, nonce, issuedAt, returnTo }
  } catch {
    return null
  }
}
