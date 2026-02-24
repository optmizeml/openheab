/**
 * V14 — Assist Mode: device token hashing (for audit only; we do not store raw tokens).
 * Verification uses existing signDeviceToken/verifyDeviceToken from lib/sidecar/device-token.
 */

import { createHash } from 'crypto'

const HASH_ALG = 'sha256'

/**
 * Hash a device token for storage or comparison. Never store raw token.
 */
export function hashDeviceToken(token: string): string {
  return createHash(HASH_ALG).update(token).digest('hex').slice(0, 64)
}
