/**
 * ECONOMIC LOCK-IN LAYER — SECTION 4: State Subscriptions
 * Notify subscribers via delivery queue (signed, idempotent, retry/backoff).
 */

import { createClient } from '@/lib/supabase/server'
import { enqueueDelivery, buildDeliveryPayload, deliveryIdempotencyKey } from '@/lib/deliveries/queue'
import type { SubjectType } from './types'

export async function notifySubscriptions(
  organizationId: string,
  subjectType: SubjectType,
  subjectFingerprint: string,
  newState: string,
  confidence: number
): Promise<{ notified: number; errors: string[] }> {
  const supabase = await createClient()
  const { data: subs } = await supabase
    .from('external_subscriptions')
    .select('id, callback_url, minimum_confidence')
    .eq('subject_type', subjectType)
    .eq('active', true)

  if (!subs || subs.length === 0) return { notified: 0, errors: [] }

  let notified = 0
  const errors: string[] = []
  const payload = buildDeliveryPayload(
    'authority.subscription',
    organizationId,
    { type: subjectType, fingerprint: subjectFingerprint },
    { event: 'authoritative_state_changed', state: newState, confidence, at: new Date().toISOString() }
  )
  const occurredAt = payload.occurredAt
  const idempotencyKey = deliveryIdempotencyKey(
    'authority.subscription',
    organizationId,
    subjectType,
    subjectFingerprint,
    payload.data,
    occurredAt
  )

  for (const sub of subs) {
    const minConf = parseFloat((sub as any).minimum_confidence ?? 0.7)
    if (confidence < minConf) continue

    try {
      await enqueueDelivery({
        organizationId,
        destinationType: 'elil_subscription',
        destinationUrl: (sub as any).callback_url,
        payload,
        idempotencyKey: `${idempotencyKey}:${(sub as any).id}`,
      })
      notified++
    } catch (e) {
      errors.push(`${(sub as any).callback_url}: ${(e as Error).message}`)
    }
  }

  return { notified, errors }
}
