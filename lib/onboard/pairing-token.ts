/**
 * MASS LAUNCH — Onboarding pairing tokens
 * Short-lived HMAC-signed tokens for sidecar/runtime pairing.
 * Replay protection: token hash stored server-side, single-use optional.
 */

import { createHmac, randomBytes, timingSafeEqual } from 'crypto'
import { createClient } from '@/lib/supabase/server'

const TTL_MS = 10 * 60 * 1000 // 10 min
const ALLOWED_USAGE = ['sidecar_device_register', 'runtime_set_token'] as const

function getSecret(): string {
  const secret =
    process.env.ONBOARD_PAIRING_SECRET ||
    process.env.SIDECAR_DEVICE_TOKEN_SECRET ||
    process.env.CONNECTOR_OAUTH_STATE_SECRET
  if (!secret || secret.length < 16) {
    throw new Error('ONBOARD_PAIRING_SECRET or SIDECAR_DEVICE_TOKEN_SECRET required (min 16 chars)')
  }
  return secret
}

export interface PairingTokenPayload {
  organizationId: string
  userId: string
  expiresAt: number
  nonce: string
  allowedUsage: string[]
}

/**
 * Create a pairing token; store hash for replay protection.
 */
export async function createPairingToken(params: {
  organizationId: string
  userId: string
  allowedUsage?: string[]
}): Promise<{ token: string; expiresAt: string; expiresInSeconds: number }> {
  const supabase = await createClient()
  const nonce = randomBytes(16).toString('hex')
  const expiresAt = Date.now() + TTL_MS
  const usage = params.allowedUsage ?? [...ALLOWED_USAGE]
  const payloadStr = [
    params.organizationId,
    params.userId,
    String(expiresAt),
    nonce,
    usage.join(','),
  ].join('|')
  const secret = getSecret()
  const sig = createHmac('sha256', secret).update(payloadStr).digest('hex')
  const token = Buffer.from(JSON.stringify({ p: payloadStr, s: sig }), 'utf8').toString('base64url')

  const tokenHash = createHmac('sha256', secret).update(token).digest('hex')
  await supabase.from('onboarding_pairing_tokens').insert({
    token_hash: tokenHash,
    organization_id: params.organizationId,
    user_id: params.userId,
    allowed_usage: usage,
    expires_at: new Date(expiresAt).toISOString(),
  })

  return {
    token,
    expiresAt: new Date(expiresAt).toISOString(),
    expiresInSeconds: Math.floor(TTL_MS / 1000),
  }
}

/**
 * Verify pairing token and consume it (set used_at) for replay protection.
 * Returns payload or null.
 */
export async function verifyPairingToken(
  token: string,
  options?: { usageRequired?: string; consume?: boolean }
): Promise<PairingTokenPayload | null> {
  try {
    const decoded = JSON.parse(Buffer.from(token, 'base64url').toString('utf8'))
    const { p: payloadStr, s: sig } = decoded
    if (!payloadStr || !sig) return null
    const secret = getSecret()
    const expected = createHmac('sha256', secret).update(payloadStr).digest('hex')
    if (
      sig.length !== expected.length ||
      !timingSafeEqual(Buffer.from(sig, 'utf8'), Buffer.from(expected, 'utf8'))
    ) {
      return null
    }
    const parts = payloadStr.split('|')
    if (parts.length < 5) return null
    const [organizationId, userId, expiresAtStr, nonce, usageStr] = parts
    const expiresAt = Number(expiresAtStr)
    if (Number.isNaN(expiresAt) || Date.now() > expiresAt) return null
    const allowedUsage = usageStr ? usageStr.split(',').filter(Boolean) : []
    if (options?.usageRequired && !allowedUsage.includes(options.usageRequired)) return null

    const tokenHash = createHmac('sha256', secret).update(token).digest('hex')
    const supabase = await createClient()
    const { data: row } = await supabase
      .from('onboarding_pairing_tokens')
      .select('id, used_at, expires_at')
      .eq('token_hash', tokenHash)
      .single()

    if (!row) return null
    if (row.used_at) return null // already used (replay)
    if (new Date(row.expires_at).getTime() < Date.now()) return null

    if (options?.consume !== false) {
      await supabase
        .from('onboarding_pairing_tokens')
        .update({ used_at: new Date().toISOString() })
        .eq('id', row.id)
    }

    return {
      organizationId,
      userId,
      expiresAt,
      nonce,
      allowedUsage,
    }
  } catch {
    return null
  }
}
