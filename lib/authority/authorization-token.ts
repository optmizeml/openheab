/**
 * TRANSACTION GATE MODE — Short-lived execution authorization tokens
 * JWT (HS256); hash stored in DB; verify checks signature, expiry, revoked, decision === allow.
 */

import { createHmac, createHash, randomUUID } from 'crypto'
import { createClient } from '@/lib/supabase/server'

const DEFAULT_TTL_SEC = 90
const ALG = 'HS256'

export interface AuthorityDecisionResult {
  decision: 'allow' | 'deny' | 'review'
  confidence: number
  reasonCode?: string
  riskLevel?: string
  operationalValidity?: string
  consequence?: string
}

export interface IssueTokenInput {
  organizationId: string | null
  subjectType: string
  subjectFingerprint: string
  workflowName: string
  intendedAction: string
  decisionResult: AuthorityDecisionResult
  verificationSnapshot?: Record<string, unknown>
}

export interface TokenPayload {
  auth_id: string
  org: string | null
  subject: { type: string; fingerprint: string }
  workflow: string
  action: string
  decision: string
  confidence: number
  exp: number
  iat?: number
}

function base64UrlEncode(buf: Buffer): string {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function base64UrlDecode(str: string): Buffer {
  let b64 = str.replace(/-/g, '+').replace(/_/g, '/')
  while (b64.length % 4) b64 += '='
  return Buffer.from(b64, 'base64')
}

function getSecret(): string {
  const secret = process.env.EXECUTIONOS_AUTH_TOKEN_SECRET ?? process.env.AUTH_TOKEN_SECRET
  if (!secret) throw new Error('EXECUTIONOS_AUTH_TOKEN_SECRET or AUTH_TOKEN_SECRET required for gate mode')
  return secret
}

/**
 * Issue a short-lived JWT and persist hash in execution_authorizations.
 * Only call when decision === 'allow'.
 */
export async function issueAuthorizationToken(input: IssueTokenInput): Promise<{ token: string; authId: string; expiresAt: Date }> {
  if (input.decisionResult.decision !== 'allow') {
    throw new Error('Cannot issue token for non-allow decision')
  }
  const supabase = await createClient()
  const secret = getSecret()
  const now = Math.floor(Date.now() / 1000)
  const exp = now + DEFAULT_TTL_SEC
  const authId = randomUUID()
  const payload: TokenPayload = {
    auth_id: authId,
    org: input.organizationId,
    subject: { type: input.subjectType, fingerprint: input.subjectFingerprint },
    workflow: input.workflowName,
    action: input.intendedAction,
    decision: input.decisionResult.decision,
    confidence: input.decisionResult.confidence,
    exp,
    iat: now,
  }
  const header = { alg: ALG, typ: 'JWT' }
  const headerB64 = base64UrlEncode(Buffer.from(JSON.stringify(header)))
  const payloadB64 = base64UrlEncode(Buffer.from(JSON.stringify(payload)))
  const toSign = `${headerB64}.${payloadB64}`
  const sig = createHmac('sha256', secret).update(toSign).digest()
  const signatureB64 = base64UrlEncode(sig)
  const token = `${toSign}.${signatureB64}`

  const tokenHash = createHash('sha256').update(token).digest('hex')
  const expiresAt = new Date(exp * 1000)

  await supabase.from('execution_authorizations').insert({
    id: authId,
    organization_id: input.organizationId,
    subject_type: input.subjectType,
    subject_fingerprint: input.subjectFingerprint,
    workflow_name: input.workflowName,
    intended_action: input.intendedAction,
    decision: input.decisionResult.decision,
    confidence: input.decisionResult.confidence,
    issued_at: new Date(now * 1000).toISOString(),
    expires_at: expiresAt.toISOString(),
    token_hash: tokenHash,
    revoked: false,
    reason_code: input.decisionResult.reasonCode ?? null,
    verification_snapshot: input.verificationSnapshot ?? null,
  })

  return { token, authId, expiresAt }
}

export interface VerifyResult {
  valid: boolean
  decision?: string
  reason?: string
  expiresAt?: string
  authId?: string
}

/**
 * Verify token: signature, not expired, not revoked, hash in DB, decision === allow.
 * Fast path: DB lookup by hash only after JWT decode + signature check.
 */
export async function verifyAuthorizationToken(token: string): Promise<VerifyResult> {
  try {
    const secret = getSecret()
    const parts = token.split('.')
    if (parts.length !== 3) return { valid: false, reason: 'invalid_format' }

    const [headerB64, payloadB64, signatureB64] = parts
    const toSign = `${headerB64}.${payloadB64}`
    const expectedSig = createHmac('sha256', secret).update(toSign).digest()
    const actualSig = base64UrlDecode(signatureB64)
    if (expectedSig.length !== actualSig.length || !expectedSig.equals(actualSig)) {
      return { valid: false, reason: 'invalid_signature' }
    }

    const payload = JSON.parse(base64UrlDecode(payloadB64).toString('utf8')) as TokenPayload
    if (!payload.exp) return { valid: false, reason: 'missing_exp' }
    if (Date.now() / 1000 >= payload.exp) {
      return { valid: false, decision: payload.decision, reason: 'expired', expiresAt: new Date(payload.exp * 1000).toISOString() }
    }
    if (payload.decision !== 'allow') {
      return { valid: false, decision: payload.decision, reason: 'decision_not_allow' }
    }

    const tokenHash = createHash('sha256').update(token).digest('hex')
    const supabase = await createClient()
    const { data: row } = await supabase
      .from('execution_authorizations')
      .select('id, revoked, decision, expires_at')
      .eq('token_hash', tokenHash)
      .single()

    if (!row) return { valid: false, reason: 'unknown_token' }
    if ((row as any).revoked) return { valid: false, decision: (row as any).decision, reason: 'revoked' }
    if ((row as any).decision !== 'allow') return { valid: false, decision: (row as any).decision, reason: 'decision_not_allow' }

    return {
      valid: true,
      decision: 'allow',
      expiresAt: (row as any).expires_at,
      authId: (row as any).id,
    }
  } catch (e) {
    return { valid: false, reason: (e as Error).message }
  }
}

/**
 * Revoke authorization by id (or by token: hash and revoke matching row).
 */
export async function revokeAuthorizationToken(id: string): Promise<void> {
  const supabase = await createClient()
  await supabase
    .from('execution_authorizations')
    .update({ revoked: true })
    .eq('id', id)
}

export async function revokeAuthorizationByToken(token: string): Promise<boolean> {
  const tokenHash = createHash('sha256').update(token).digest('hex')
  const supabase = await createClient()
  const { data } = await supabase
    .from('execution_authorizations')
    .select('id')
    .eq('token_hash', tokenHash)
    .single()
  if (!data) return false
  await revokeAuthorizationToken((data as any).id)
  return true
}

/**
 * Revoke all active (non-revoked, not expired) tokens matching subject (and optional workflow).
 * Called when authoritative_state changes to a contradicting state (e.g. invalid, revoked).
 */
export async function revokeActiveTokensForSubject(
  organizationId: string | null,
  subjectType: string,
  subjectFingerprint: string,
  workflowName?: string
): Promise<number> {
  const supabase = await createClient()
  const now = new Date().toISOString()
  let query = supabase
    .from('execution_authorizations')
    .select('id')
    .eq('subject_type', subjectType)
    .eq('subject_fingerprint', subjectFingerprint)
    .eq('revoked', false)
    .gt('expires_at', now)
  if (organizationId) {
    query = query.eq('organization_id', organizationId)
  }
  if (workflowName) {
    query = query.eq('workflow_name', workflowName)
  }
  const { data: rows } = await query
  if (!rows?.length) return 0
  for (const row of rows) {
    await supabase
      .from('execution_authorizations')
      .update({ revoked: true })
      .eq('id', (row as any).id)
  }
  return rows.length
}

/**
 * Enqueue execution.authorization_revoked to subscription callbacks (same as authority.subscription).
 */
export async function notifyAuthorizationRevoked(
  organizationId: string,
  subjectType: string,
  subjectFingerprint: string,
  reason: string
): Promise<void> {
  const { enqueueDelivery, buildDeliveryPayload, deliveryIdempotencyKey } = await import('@/lib/deliveries/queue')
  const { createClient } = await import('@/lib/supabase/server')
  const supabase = await createClient()
  const { data: subs } = await supabase
    .from('external_subscriptions')
    .select('id, callback_url')
    .eq('subject_type', subjectType)
    .eq('active', true)
  const payload = buildDeliveryPayload(
    'execution.authorization_revoked',
    organizationId,
    { type: subjectType, fingerprint: subjectFingerprint },
    { reason, at: new Date().toISOString() }
  )
  const occurredAt = payload.occurredAt
  const idempotencyKey = deliveryIdempotencyKey(
    'execution.authorization_revoked',
    organizationId,
    subjectType,
    subjectFingerprint,
    payload.data,
    occurredAt
  )
  for (const sub of subs ?? []) {
    try {
      await enqueueDelivery({
        organizationId,
        destinationType: 'elil_subscription',
        destinationUrl: (sub as any).callback_url,
        payload,
        idempotencyKey: `${idempotencyKey}:${(sub as any).id}`,
      })
    } catch (e) {
      console.warn('[Gate] Notify authorization revoked failed:', e)
    }
  }
}
