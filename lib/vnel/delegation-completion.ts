/**
 * VNEL — Execution completion callbacks (Section 3).
 * Outbound events: execution.delegated.completed | execution.delegated.failed
 * Use delivery queue only; never direct fetch.
 */

import { createClient } from '@/lib/supabase/server'
import { enqueueDelivery } from '@/lib/deliveries/queue'

export type DelegatedEventType = 'execution.delegated.completed' | 'execution.delegated.failed'

export interface DelegatedCompletionPayload {
  tracking_id: string
  subject: { type: string; fingerprint: string }
  final_state: string
  confidence: number
  attestation_id?: string
  authoritative: boolean
}

/**
 * Enqueue a delegation completion event to the external system's callback URL.
 * Uses delivery queue (webhook type) with signed payload.
 */
export async function emitDelegationCompletion(
  params: {
    trackingId: string
    organizationId: string | null
    subjectType: string
    subjectFingerprint: string
    finalState: string
    confidence: number
    attestationId?: string
    authoritative: boolean
    eventType: DelegatedEventType
    callbackUrl: string
    secret?: string
  }
): Promise<string> {
  const payload: DelegatedCompletionPayload = {
    tracking_id: params.trackingId,
    subject: { type: params.subjectType, fingerprint: params.subjectFingerprint },
    final_state: params.finalState,
    confidence: params.confidence,
    attestation_id: params.attestationId,
    authoritative: params.authoritative,
  }
  const idempotencyKey = `delegated:${params.eventType}:${params.trackingId}:${params.finalState}`
  return enqueueDelivery({
    organizationId: params.organizationId ?? undefined,
    destinationType: 'webhook',
    destinationUrl: params.callbackUrl,
    payload: { type: params.eventType, ...payload, occurredAt: new Date().toISOString() },
    idempotencyKey,
    secret: params.secret,
  })
}

/**
 * Resolve delegation callback URL for an organization (from counterparty_links or org setting).
 */
export async function getDelegationCallbackUrl(organizationId: string | null): Promise<string | null> {
  if (!organizationId) return null
  const supabase = await createClient()
  const { data: link } = await supabase
    .from('counterparty_links')
    .select('delegation_callback_url')
    .or(`org_a_id.eq.${organizationId},org_b_id.eq.${organizationId}`)
    .eq('delegation_mode', true)
    .not('delegation_callback_url', 'is', null)
    .limit(1)
    .single()
  return (link as any)?.delegation_callback_url ?? null
}
