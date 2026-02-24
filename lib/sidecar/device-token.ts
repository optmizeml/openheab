/**
 * SIDECAR — Ephemeral device token (HMAC, 10 min TTL)
 * Used by browser extension / runtime-node to connect to ExecutionOS.
 * No credentials stored; org + user + deviceId only.
 */

import { createHmac, randomBytes, timingSafeEqual } from 'crypto'

const DEVICE_TOKEN_TTL_MS = 10 * 60 * 1000
const HMAC_ALG = 'sha256'

function getSecret(): string {
  const secret =
    process.env.SIDECAR_DEVICE_TOKEN_SECRET ||
    process.env.CONNECTOR_OAUTH_STATE_SECRET ||
    process.env.SECRETS_MASTER_KEY
  if (!secret || secret.length < 16) {
    throw new Error(
      'SIDECAR_DEVICE_TOKEN_SECRET or SECRETS_MASTER_KEY required (min 16 chars)'
    )
  }
  return secret
}

export interface DeviceTokenPayload {
  orgId: string
  userId: string
  deviceId: string
  nonce: string
  issuedAt: number
}

/**
 * Sign device token payload; returns base64url token.
 */
export function signDeviceToken(payload: {
  orgId: string
  userId: string
  deviceId: string
}): string {
  const nonce = randomBytes(16).toString('hex')
  const issuedAt = Date.now()
  const payloadStr = [payload.orgId, payload.userId, payload.deviceId, nonce, issuedAt].join('|')
  const secret = getSecret()
  const sig = createHmac(HMAC_ALG, secret).update(payloadStr).digest('base64url')
  const token = Buffer.from(JSON.stringify({ payloadStr, sig }), 'utf8').toString('base64url')
  return token
}

const ROTATION_SKEW_MS = 60 * 1000 // 60s skew for clock drift

/**
 * Verify device token and TTL; return payload or null.
 * If options.lastTokenIssuedAt is set (ISO string), tokens issued before that time (minus skew) are rejected (rotation).
 */
export function verifyDeviceToken(
  token: string,
  options?: { lastTokenIssuedAt?: string | null }
): DeviceTokenPayload | null {
  try {
    const decoded = JSON.parse(Buffer.from(token, 'base64url').toString('utf8'))
    const { payloadStr, sig } = decoded
    const secret = getSecret()
    const expected = createHmac(HMAC_ALG, secret).update(payloadStr).digest('base64url')
    if (
      sig.length !== expected.length ||
      !timingSafeEqual(Buffer.from(sig, 'utf8'), Buffer.from(expected, 'utf8'))
    ) {
      return null
    }
    const [orgId, userId, deviceId, nonce, issuedAtStr] = payloadStr.split('|')
    const issuedAt = Number(issuedAtStr)
    if (Number.isNaN(issuedAt) || Date.now() - issuedAt > DEVICE_TOKEN_TTL_MS) {
      return null
    }
    if (options?.lastTokenIssuedAt) {
      const cutoff = new Date(options.lastTokenIssuedAt).getTime() - ROTATION_SKEW_MS
      if (issuedAt < cutoff) {
        return null
      }
    }
    return { orgId, userId, deviceId, nonce, issuedAt }
  } catch {
    return null
  }
}
