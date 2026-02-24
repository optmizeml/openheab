/**
 * INVARIANT ENFORCEMENT — Idempotency & replay safety
 * Prevents duplicate execution of operations via idempotency keys.
 */

import { createClient } from '@/lib/supabase/server'
import { createHash } from 'crypto'

/**
 * Generate deterministic idempotency key hash from request parameters.
 */
export function generateIdempotencyKeyHash(params: {
  organizationId?: string
  system: string
  workflow: string
  subjectType: string
  subjectFingerprint: string
  action: string
  metadata?: Record<string, unknown>
}): string {
  const key = JSON.stringify({
    org: params.organizationId ?? '',
    system: params.system,
    workflow: params.workflow,
    subject: `${params.subjectType}:${params.subjectFingerprint}`,
    action: params.action,
    metadata: params.metadata ?? {},
  })
  return createHash('sha256').update(key).digest('hex')
}

/**
 * Alias for generateIdempotencyKeyHash (for compatibility).
 */
export function hashIdempotencyKey(params: {
  organizationId?: string
  endpoint: string
  subjectType: string
  subjectFingerprint: string
  intendedAction: string
  externalSystem: string
  workflowName: string
  metadata?: Record<string, unknown>
}): string {
  return generateIdempotencyKeyHash({
    organizationId: params.organizationId,
    system: params.externalSystem,
    workflow: params.workflowName,
    subjectType: params.subjectType,
    subjectFingerprint: params.subjectFingerprint,
    action: params.intendedAction,
    metadata: params.metadata,
  })
}

/**
 * Check if idempotency key exists and return cached response if found.
 */
export async function checkIdempotency(params: {
  keyHash: string
  organizationId?: string
  endpoint: string
}): Promise<{ exists: boolean; responseBody?: unknown; responseStatus?: number }> {
  try {
    const supabase = await createClient()
    const { data } = await supabase
      .from('idempotency_keys')
      .select('response_body, response_status')
      .eq('key_hash', params.keyHash)
      .gt('expires_at', new Date().toISOString())
      .single()

    if (data) {
      return {
        exists: true,
        responseBody: data.response_body,
        responseStatus: data.response_status as number,
      }
    }
    return { exists: false }
  } catch (e) {
    // If not found or error, allow request to proceed
    return { exists: false }
  }
}

/**
 * Store idempotency key with response for future deduplication.
 */
export async function storeIdempotencyKey(params: {
  keyHash: string
  organizationId?: string
  endpoint: string
  responseBody: unknown
  responseStatus: number
  ttlMinutes?: number
}): Promise<void> {
  try {
    const supabase = await createClient()
    const expiresAt = new Date()
    expiresAt.setMinutes(expiresAt.getMinutes() + (params.ttlMinutes ?? 2))

    await supabase.from('idempotency_keys').insert({
      key_hash: params.keyHash,
      organization_id: params.organizationId ?? null,
      endpoint: params.endpoint,
      response_body: params.responseBody,
      response_status: params.responseStatus,
      expires_at: expiresAt.toISOString(),
    })
  } catch (e) {
    // If insert fails (e.g., duplicate), that's okay - idempotency is working
    console.warn('[Invariants] Failed to store idempotency key', e)
  }
}
