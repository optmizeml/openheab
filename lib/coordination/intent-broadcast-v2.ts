/**
 * ICIN — Intent Broadcast Engine (Preflight)
 * Broadcast minimal public intent before execution; no PII, no central lock.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import {
  subjectHash,
  canonicalIntentHash,
  desiredStateHash,
  windowStartMinute,
  type IntentType,
} from './intent-hash'
import { computeOrgIdHash } from './subject-hash'

export type RefusalCode =
  | 'blocked_guardian'
  | 'blocked_scope'
  | 'blocked_budget'
  | 'blocked_contract'
  | 'blocked_slo'
  | 'blocked_circuit'
  | 'blocked_killswitch'

const CONFLICT_PRONE_ACTION_KEYS = new Set([
  'update_state',
  'repair_drift',
  'close_ticket',
  'publish_proof',
])

const DEFAULT_TTL_SECONDS = 300
const RESERVATION_TTL_SECONDS = 120

export interface BroadcastPreflightIntentParams {
  orgId: string
  subjectType: string
  subjectFingerprint: string
  intentType: IntentType
  actionKey: string
  desiredState: unknown
  planeHint: 'connectors' | 'sidecar' | 'runtime_node' | null
  behaviorMode: 'observe' | 'assist' | 'rely' | 'delegate'
  coordinationLevel: 'isolated' | 'observed' | 'aligned' | 'synchronized'
  confidence: number
  /** If set, broadcast "waiting" intent with this refusal (do not claim "doing") */
  refusalCode?: RefusalCode | null
}

export interface BroadcastPreflightIntentResult {
  subject_hash: string
  canonical_intent_hash: string
  expires_at: string
}

/**
 * Broadcast preflight intent (or waiting intent if blocked).
 * Call only after local gates have been evaluated; use refusalCode when not eligible.
 */
export async function broadcastPreflightIntent(
  supabase: SupabaseClient,
  params: BroadcastPreflightIntentParams
): Promise<BroadcastPreflightIntentResult> {
  const now = new Date()
  const subjHash = subjectHash(params.subjectType, params.subjectFingerprint)
  const desiredStateHashVal = desiredStateHash(params.desiredState)
  const windowMin = windowStartMinute(now)

  const canonHash = canonicalIntentHash({
    subjectHash: subjHash,
    intentType: params.intentType,
    actionKey: params.actionKey,
    desiredStateHash: desiredStateHashVal,
    windowStartMinute: windowMin,
  })

  const orgHash = computeOrgIdHash(params.orgId)
  const expiresAt = new Date(now.getTime() + DEFAULT_TTL_SECONDS * 1000).toISOString()

  const row: Record<string, unknown> = {
    intent_hash: canonHash,
    organization_fingerprint: orgHash,
    subject_type: params.subjectType,
    subject_fingerprint: params.subjectFingerprint,
    desired_state: '',
    initiating_behavior_mode: params.behaviorMode === 'delegate' ? 'delegated' : params.behaviorMode === 'rely' ? 'passive' : params.behaviorMode === 'assist' ? 'assisted' : 'verify',
    expires_at: expiresAt,
    confidence_level: Math.min(1, Math.max(0, params.confidence)),
    coordination_preference: 'align',
    subject_hash: subjHash,
    canonical_intent_hash: canonHash,
    intent_type: params.intentType,
    action_key: params.actionKey,
    desired_state_hash: desiredStateHashVal,
    plane_hint: params.planeHint,
    ttl_seconds: DEFAULT_TTL_SECONDS,
    created_at: now.toISOString(),
    org_id_hash: orgHash,
    confidence: Math.min(1, Math.max(0, params.confidence)),
    coordination_level_snapshot: params.coordinationLevel,
    mode_snapshot: params.behaviorMode,
    refusal_code: params.refusalCode ?? null,
  }

  await supabase.from('public_intents').upsert(row as any, { onConflict: 'intent_hash' })

  const shouldReserve =
    !params.refusalCode &&
    (params.behaviorMode === 'assist' || params.behaviorMode === 'rely' || params.behaviorMode === 'delegate') &&
    CONFLICT_PRONE_ACTION_KEYS.has(params.actionKey)

  if (shouldReserve) {
    const reservationExpires = new Date(now.getTime() + RESERVATION_TTL_SECONDS * 1000).toISOString()
    const { data: existing } = await supabase
      .from('intent_reservations')
      .select('id')
      .eq('subject_hash', subjHash)
      .eq('org_id_hash', orgHash)
      .gt('expires_at', now.toISOString())
      .maybeSingle()
    if (!existing) {
      try {
        await supabase.from('intent_reservations').insert({
          intent_hash: canonHash,
          organization_fingerprint: orgHash,
          valid_until: reservationExpires,
          confidence: params.confidence,
          subject_hash: subjHash,
          canonical_intent_hash: canonHash,
          expires_at: reservationExpires,
          org_id_hash: orgHash,
        })
      } catch {}
    }
  }

  return { subject_hash: subjHash, canonical_intent_hash: canonHash, expires_at: expiresAt }
}
