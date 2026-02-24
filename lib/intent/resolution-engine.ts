/**
 * Phase 34 — Intent resolution engine.
 * When new authoritative or derived state appears, check if it satisfies any pending OperationalIntent.
 * Event-driven: no polling. Hook from settlement engine and state engine.
 */

import type { SupabaseClient } from '@supabase/supabase-js'

export type IntentStatus = 'pending' | 'fulfilled' | 'blocked' | 'expired'
export type IntentCreatedVia = 'api' | 'sidecar' | 'connector' | 'runtime'

/**
 * Phase 33: Create an OperationalIntent (declared desired outcome). Not a workflow.
 */
export async function createOperationalIntent(
  supabase: SupabaseClient,
  params: {
    organizationId: string
    subjectType: string
    subjectFingerprint: string
    desiredState: string
    expiresAt?: string | null
    createdVia: IntentCreatedVia
    counterpartyFingerprint?: string | null
    /** Set when intent is created by Ambient Attention Engine; shown as proactive guarantee. */
    isProactive?: boolean
    /** ACL: Behavior mode for coordination preference */
    behaviorMode?: string
    /** ACL: Coordination preference */
    coordinationPreference?: 'observe' | 'align' | 'reserve'
    /** ACL: Confidence level */
    confidenceLevel?: number
  }
): Promise<{ id: string; intentHash?: string }> {
  const now = new Date().toISOString()
  const row: Record<string, unknown> = {
    organization_id: params.organizationId,
    subject_type: params.subjectType,
    subject_fingerprint: params.subjectFingerprint,
    desired_state: params.desiredState,
    expires_at: params.expiresAt ?? null,
    created_via: params.createdVia,
    counterparty_fingerprint: params.counterpartyFingerprint ?? null,
    status: 'pending',
    updated_at: now,
  }
  if (params.isProactive === true) row.is_proactive = true
  const { data, error } = await supabase
    .from('operational_intents')
    .insert(row)
    .select('id')
    .single()
  if (error) throw error

  // ACL: Broadcast intent if behavior mode and coordination preference provided
  let intentHash: string | undefined
  if (params.behaviorMode && params.coordinationPreference) {
    try {
      const { broadcastIntent } = await import('@/lib/coordination/intent-broadcast')
      const { createReservationWindow } = await import('@/lib/coordination/reservation')
      const { deriveOrgFingerprint } = await import('@/lib/reputation/compute')
      
      intentHash = await broadcastIntent({
        organizationId: params.organizationId,
        subjectType: params.subjectType,
        subjectFingerprint: params.subjectFingerprint,
        desiredState: params.desiredState,
        initiatingBehaviorMode: params.behaviorMode as any,
        confidenceLevel: params.confidenceLevel ?? 0.8,
        coordinationPreference: params.coordinationPreference,
        expiresInMinutes: params.expiresAt
          ? Math.max(1, Math.floor((new Date(params.expiresAt).getTime() - Date.now()) / (60 * 1000)))
          : 30,
      })
      
      // Create reservation window if preference is 'reserve' and behavior mode >= passive
      if (params.coordinationPreference === 'reserve' && (params.behaviorMode === 'passive' || params.behaviorMode === 'delegated')) {
        const orgFingerprint = deriveOrgFingerprint(params.organizationId)
        const validUntil = params.expiresAt ?? new Date(Date.now() + 30 * 60 * 1000).toISOString()
        await createReservationWindow({
          intentHash,
          organizationFingerprint: orgFingerprint,
          validUntil,
          confidence: params.confidenceLevel ?? 0.8,
        }).catch(() => {})
      }
    } catch (e) {
      // Best-effort; don't fail intent creation
      console.warn('[ACL] Failed to broadcast intent:', e)
    }
  }

  return { id: (data as any).id, intentHash }
}

/**
 * Check pending intents for (org, subject_type, subject_fingerprint).
 * If current state matches desired_state and finality is firm+ => fulfill.
 * If state contradicts (e.g. conflict) => block.
 * If expires_at passed => expire.
 */
export async function resolveIntentsForState(params: {
  supabase: SupabaseClient
  organizationId: string
  subjectType: string
  subjectFingerprint: string
  currentState: string
  executionEventId: string
  finality: string
  isContradiction?: boolean
}): Promise<{ fulfilled: string[]; blocked: string[]; expired: string[] }> {
  const {
    supabase,
    organizationId,
    subjectType,
    subjectFingerprint,
    currentState,
    executionEventId,
    finality,
    isContradiction = false,
  } = params

  const now = new Date().toISOString()
  const fulfilled: string[] = []
  const blocked: string[] = []
  const expired: string[] = []

  const { data: pending } = await supabase
    .from('operational_intents')
    .select('id, desired_state, expires_at')
    .eq('organization_id', organizationId)
    .eq('subject_type', subjectType)
    .eq('subject_fingerprint', subjectFingerprint)
    .eq('status', 'pending')

  if (!pending?.length) return { fulfilled, blocked, expired }

  const isFirmOrIrreversible = finality === 'firm' || finality === 'irreversible'

  for (const row of pending as { id: string; desired_state: string; expires_at: string | null }[]) {
    if (row.expires_at && row.expires_at < now) {
      await supabase
        .from('operational_intents')
        .update({ status: 'expired', updated_at: now })
        .eq('id', row.id)
      expired.push(row.id)
      continue
    }
    if (isContradiction) {
      await supabase
        .from('operational_intents')
        .update({ status: 'blocked', blocking_execution_event_id: executionEventId, updated_at: now })
        .eq('id', row.id)
      blocked.push(row.id)
      continue
    }
    const stateMatches = currentState === row.desired_state
    if (stateMatches && isFirmOrIrreversible) {
      await supabase
        .from('operational_intents')
        .update({
          status: 'fulfilled',
          fulfillment_execution_event_id: executionEventId,
          updated_at: now,
        })
        .eq('id', row.id)
      fulfilled.push(row.id)
    }
  }

  if (fulfilled.length > 0) {
    try {
      const { enqueueDelivery } = await import('@/lib/deliveries/queue')
      const defaultSecret = process.env.WEBHOOK_SECRET ?? process.env.EXECUTIONOS_LEDGER_SIGNING_SECRET
      const { data: endpoints } = await supabase
        .from('webhook_endpoints')
        .select('url')
        .eq('organization_id', organizationId)
        .eq('active', true)
      for (const e of endpoints ?? []) {
        const url = (e as { url: string }).url
        if (url) {
          await enqueueDelivery({
            organizationId,
            destinationType: 'webhook',
            destinationUrl: url,
            payload: {
              type: 'executionos.intent.resolved',
              intent_ids: fulfilled,
              execution_event_id: executionEventId,
              subject_type: subjectType,
              subject_fingerprint: subjectFingerprint,
              state: currentState,
              occurredAt: now,
            },
            idempotencyKey: `intent_resolved:${executionEventId}:${fulfilled.join(',')}`,
            secret: defaultSecret,
          }).catch(() => {})
        }
      }
    } catch {
      // best-effort emit
    }
    try {
      const { recordFeedEvent, FEED_SUMMARIES } = await import('@/lib/execution/feed-writer')
      const { createServiceClient } = await import('@/lib/supabase/service')
      const svc = createServiceClient()
      await recordFeedEvent(svc, {
        organizationId,
        sourceType: 'intent',
        executionEventId,
        intentId: fulfilled[0] ?? null,
        subjectType,
        subjectFingerprint,
        humanSummary: FEED_SUMMARIES.intent_fulfilled,
        status: 'executed',
      })
    } catch {
      /* ignore */
    }
  }

  if (blocked.length > 0) {
    try {
      const { recordFeedEvent, FEED_SUMMARIES } = await import('@/lib/execution/feed-writer')
      const { createServiceClient } = await import('@/lib/supabase/service')
      const svc = createServiceClient()
      await recordFeedEvent(svc, {
        organizationId,
        sourceType: 'intent',
        executionEventId,
        intentId: blocked[0] ?? null,
        subjectType,
        subjectFingerprint,
        humanSummary: FEED_SUMMARIES.intent_blocked,
        status: 'blocked',
      })
    } catch {
      /* ignore */
    }
  }

  return { fulfilled, blocked, expired }
}

/**
 * Get whether an execution event fulfills or blocked an intent (for verify page).
 */
export async function getIntentFulfillmentForEvent(
  supabase: SupabaseClient,
  executionEventId: string
): Promise<{ fulfillsIntent: boolean; blocked: boolean }> {
  const { data: fulfilledRows } = await supabase
    .from('operational_intents')
    .select('id')
    .eq('fulfillment_execution_event_id', executionEventId)
    .limit(1)
  const { data: blockedRows } = await supabase
    .from('operational_intents')
    .select('id')
    .eq('blocking_execution_event_id', executionEventId)
    .limit(1)
  return {
    fulfillsIntent: (fulfilledRows?.length ?? 0) > 0,
    blocked: (blockedRows?.length ?? 0) > 0,
  }
}

/**
 * Phase 35: Get intent signals for OperationalState (same org + subject only).
 */
export async function getIntentSignalsForState(
  supabase: SupabaseClient,
  organizationId: string,
  subjectType: string,
  subjectFingerprint: string,
  executionEventId: string | undefined
): Promise<{ satisfies_intent: boolean; intent_pending: boolean }> {
  let satisfies_intent = false
  if (executionEventId) {
    const { data } = await supabase
      .from('operational_intents')
      .select('id')
      .eq('organization_id', organizationId)
      .eq('subject_type', subjectType)
      .eq('subject_fingerprint', subjectFingerprint)
      .eq('fulfillment_execution_event_id', executionEventId)
      .limit(1)
    satisfies_intent = (data?.length ?? 0) > 0
  }
  const intent_pending = await hasPendingIntent(supabase, organizationId, subjectType, subjectFingerprint)
  return { satisfies_intent, intent_pending }
}

/**
 * Check if there is a pending intent for (org, subject_type, subject_fingerprint).
 */
export async function hasPendingIntent(
  supabase: SupabaseClient,
  organizationId: string,
  subjectType: string,
  subjectFingerprint: string
): Promise<boolean> {
  const now = new Date().toISOString()
  const { data } = await supabase
    .from('operational_intents')
    .select('id')
    .eq('organization_id', organizationId)
    .eq('subject_type', subjectType)
    .eq('subject_fingerprint', subjectFingerprint)
    .eq('status', 'pending')
    .or('expires_at.is.null,expires_at.gt.' + now)
    .limit(1)
  return (data?.length ?? 0) > 0
}
