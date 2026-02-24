/**
 * Ambient Attention Engine — Reasoner. Converts observations into intents only; never executes.
 * Loads unprocessed observations, groups by subject, scores, creates operational intents when above threshold.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { createOperationalIntent } from '@/lib/intent/resolution-engine'
import { recordFeedEvent } from '@/lib/execution/feed-writer'

const ATTENTION_THRESHOLD = 0.5
const WEIGHTS = {
  repeated_failures: 0.5,
  manual_actions: 0.7,
  manual_login_required: 0.7,
  manual_login_after_system: 0.7,
  user_correction: 0.7,
  temporal_predictability: 0.4,
  reliability_drop: 0.4,
  retries_high: 0.3,
  stuck_pending: 0.4,
} as Record<string, number>

const INTENT_BY_OBSERVATION: Record<string, string> = {
  manual_login_required: 'maintain_session',
  manual_login_after_system: 'maintain_session',
  user_correction: 'stabilize_field_state',
  repeated_failures: 'monitor_subject',
  reliability_drop: 'monitor_subject',
  stuck_pending: 'monitor_subject',
  retries_high: 'monitor_subject',
}

const FEED_MESSAGES: Record<string, string> = {
  maintain_session: 'System noticed repeated manual steps.',
  stabilize_field_state: 'System adapting to observed behavior.',
  monitor_subject: 'Preparing to monitor this workflow.',
}

export interface ProcessResult {
  processed: number
  intentsCreated: number
}

/**
 * Load unprocessed observations for org, group by subject, compute score, create intent if above threshold.
 * Marks observations processed. Never executes; only creates intents and feed events.
 */
export async function processAttentionQueue(
  supabase: SupabaseClient,
  organizationId: string
): Promise<ProcessResult> {
  const { data: rows } = await supabase
    .from('attention_observations')
    .select('id, source_type, subject_type, subject_fingerprint, observation_type, observation_strength, details')
    .eq('organization_id', organizationId)
    .is('processed_at', null)
    .order('created_at', { ascending: true })

  if (!rows?.length) return { processed: 0, intentsCreated: 0 }

  type Row = {
    id: string
    source_type: string
    subject_type: string | null
    subject_fingerprint: string | null
    observation_type: string
    observation_strength: number
    details: Record<string, unknown> | null
  }

  const bySubject = new Map<string, { ids: string[]; scores: Record<string, number> }>()
  for (const r of rows as Row[]) {
    const st = (r.subject_type ?? 'task') + '|' + (r.subject_fingerprint ?? 'unknown')
    if (!bySubject.has(st)) {
      bySubject.set(st, { ids: [], scores: {} })
    }
    const rec = bySubject.get(st)!
    rec.ids.push(r.id)
    const w = WEIGHTS[r.observation_type] ?? 0.4
    rec.scores[r.observation_type] = (rec.scores[r.observation_type] ?? 0) + r.observation_strength * w
  }

  const now = new Date().toISOString()
  let intentsCreated = 0

  for (const [subjectKey, { ids, scores }] of bySubject.entries()) {
    const [subjectType, subjectFingerprint] = subjectKey.split('|')
    const attentionScore =
      (scores.repeated_failures ?? 0) +
      (scores.manual_actions ?? 0) +
      (scores.manual_login_required ?? 0) +
      (scores.manual_login_after_system ?? 0) +
      (scores.user_correction ?? 0) +
      (scores.temporal_predictability ?? 0) +
      (scores.reliability_drop ?? 0) +
      (scores.retries_high ?? 0) +
      (scores.stuck_pending ?? 0)

    if (attentionScore < ATTENTION_THRESHOLD) {
      await supabase
        .from('attention_observations')
        .update({ processed_at: now })
        .in('id', ids)
      continue
    }

    const dominantType = Object.entries(scores).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'repeated_failures'
    const desiredState = INTENT_BY_OBSERVATION[dominantType] ?? 'monitor_subject'
    const feedMessage = FEED_MESSAGES[desiredState] ?? FEED_MESSAGES.monitor_subject

    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()
    const { id: intentId } = await createOperationalIntent(supabase, {
      organizationId,
      subjectType: subjectType ?? 'task',
      subjectFingerprint: subjectFingerprint ?? 'unknown',
      desiredState,
      expiresAt,
      createdVia: 'api',
      isProactive: true,
    })
    intentsCreated++

    await recordFeedEvent(supabase, {
      organizationId,
      sourceType: 'runtime',
      intentId,
      subjectType: subjectType ?? null,
      subjectFingerprint: subjectFingerprint ?? null,
      humanSummary: feedMessage,
      status: 'info',
    })

    await supabase
      .from('attention_observations')
      .update({ processed_at: now })
      .in('id', ids)
  }

  return { processed: rows.length, intentsCreated }
}
