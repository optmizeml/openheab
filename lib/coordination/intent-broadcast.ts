/**
 * Autonomous Coordination Layer — Intent Broadcast
 * Pre-execution intent advertisement without PII.
 */

import { createHash } from 'crypto'
import { createServiceClient } from '@/lib/supabase/service'
import { deriveOrgFingerprint } from '@/lib/reputation/compute'
import type { BehaviorMode } from '@/lib/network/behavior-modes'

export type CoordinationPreference = 'observe' | 'align' | 'reserve'

export interface IntentBroadcast {
  intentHash: string
  organizationFingerprint: string
  subjectType: string
  subjectFingerprint: string
  desiredState: string
  initiatingBehaviorMode: BehaviorMode
  expiresAt: string
  confidenceLevel: number
  coordinationPreference: CoordinationPreference
  createdAt: string
  supersededBy?: string | null
}

/**
 * Generate intent hash: sha256(orgFingerprint + subjectFingerprint + desiredState + timestamp_bucket)
 */
export function generateIntentHash(params: {
  organizationId: string
  subjectFingerprint: string
  desiredState: string
  timestampBucket: string // Round to 5-minute bucket
}): string {
  const orgFingerprint = deriveOrgFingerprint(params.organizationId)
  const payload = [
    orgFingerprint,
    params.subjectFingerprint,
    params.desiredState,
    params.timestampBucket,
  ].join('|')
  return createHash('sha256').update(payload).digest('hex')
}

/**
 * Round timestamp to 5-minute bucket.
 */
export function roundToIntentBucket(timestamp: Date): string {
  const ms = timestamp.getTime()
  const bucketMs = 5 * 60 * 1000 // 5 minutes
  const rounded = Math.floor(ms / bucketMs) * bucketMs
  return new Date(rounded).toISOString()
}

/**
 * Broadcast intent (create or update).
 */
export async function broadcastIntent(params: {
  organizationId: string
  subjectType: string
  subjectFingerprint: string
  desiredState: string
  initiatingBehaviorMode: BehaviorMode
  confidenceLevel: number
  coordinationPreference: CoordinationPreference
  expiresInMinutes?: number
}): Promise<string> {
  const supabase = createServiceClient()
  const now = new Date()
  const timestampBucket = roundToIntentBucket(now)
  const expiresAt = new Date(now.getTime() + (params.expiresInMinutes ?? 30) * 60 * 1000)

  const intentHash = generateIntentHash({
    organizationId: params.organizationId,
    subjectFingerprint: params.subjectFingerprint,
    desiredState: params.desiredState,
    timestampBucket,
  })

  const orgFingerprint = deriveOrgFingerprint(params.organizationId)

  // Upsert intent (supersedes any existing for same hash)
  await supabase
    .from('public_intents')
    .upsert(
      {
        intent_hash: intentHash,
        organization_fingerprint: orgFingerprint,
        subject_type: params.subjectType,
        subject_fingerprint: params.subjectFingerprint,
        desired_state: params.desiredState,
        initiating_behavior_mode: params.initiatingBehaviorMode,
        expires_at: expiresAt.toISOString(),
        confidence_level: params.confidenceLevel,
        coordination_preference: params.coordinationPreference,
      },
      { onConflict: 'intent_hash' }
    )

  return intentHash
}

/**
 * Get active intents for a subject.
 */
export async function getActiveIntentsForSubject(
  subjectType: string,
  subjectFingerprint: string
): Promise<IntentBroadcast[]> {
  const supabase = createServiceClient()
  const { data } = await supabase
    .from('public_intents')
    .select('*')
    .eq('subject_type', subjectType)
    .eq('subject_fingerprint', subjectFingerprint)
    .gt('expires_at', new Date().toISOString())
    .is('superseded_by', null)
    .order('created_at', { ascending: false })

  if (!data) return []
  return data.map((r: any) => ({
    intentHash: r.intent_hash,
    organizationFingerprint: r.organization_fingerprint,
    subjectType: r.subject_type,
    subjectFingerprint: r.subject_fingerprint,
    desiredState: r.desired_state,
    initiatingBehaviorMode: r.initiating_behavior_mode,
    expiresAt: r.expires_at,
    confidenceLevel: r.confidence_level,
    coordinationPreference: r.coordination_preference,
    createdAt: r.created_at,
    supersededBy: r.superseded_by,
  }))
}

/**
 * Get intent by hash.
 */
export async function getIntentByHash(intentHash: string): Promise<IntentBroadcast | null> {
  const supabase = createServiceClient()
  const { data } = await supabase
    .from('public_intents')
    .select('*')
    .eq('intent_hash', intentHash)
    .gt('expires_at', new Date().toISOString())
    .maybeSingle()

  if (!data) return null
  const r = data as any
  return {
    intentHash: r.intent_hash,
    organizationFingerprint: r.organization_fingerprint,
    subjectType: r.subject_type,
    subjectFingerprint: r.subject_fingerprint,
    desiredState: r.desired_state,
    initiatingBehaviorMode: r.initiating_behavior_mode,
    expiresAt: r.expires_at,
    confidenceLevel: r.confidence_level,
    coordinationPreference: r.coordination_preference,
    createdAt: r.created_at,
    supersededBy: r.superseded_by,
  }
}
