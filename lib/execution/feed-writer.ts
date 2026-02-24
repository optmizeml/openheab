/**
 * Execution Feed — human-readable activity stream. Deterministic summaries, no secrets/PII.
 * Optional undo window for pending execution (cancel before execution starts).
 * Uses service role for writes so cron/background can record events.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { createHmac, createHash } from 'crypto'
import { createServiceClient } from '@/lib/supabase/service'

const UNDO_WINDOW_SECONDS = 8
const SUMMARY_MAX_LEN = 280

export type FeedSourceType = 'connector' | 'sidecar' | 'runtime' | 'intent' | 'settlement' | 'autopilot'
export type FeedStatus = 'info' | 'pending' | 'executed' | 'skipped' | 'blocked' | 'failed'
export type FeedReferenceType = 'connector_queue' | 'sidecar_plan' | null

export interface RecordFeedEventInput {
  organizationId: string
  sourceType: FeedSourceType
  executionEventId?: string | null
  runId?: string | null
  intentId?: string | null
  subjectType?: string | null
  subjectFingerprint?: string | null
  humanSummary: string
  machineState?: Record<string, unknown> | null
  status: FeedStatus
  /** If pending and cancellable, set undo window and store reference for undo. */
  undoReference?: { referenceType: FeedReferenceType; referenceId: string } | null
}

function truncateSummary(s: string): string {
  if (s.length <= SUMMARY_MAX_LEN) return s
  return s.slice(0, SUMMARY_MAX_LEN - 3) + '...'
}

function getUndoSecret(): string {
  return process.env.EXECUTION_FEED_UNDO_SECRET || process.env.CRON_SECRET || 'feed-undo-default'
}

/** Compute undo token for an event (client receives this to call undo API). */
export function computeUndoToken(eventId: string, organizationId: string): string {
  const secret = getUndoSecret()
  return createHmac('sha256', secret).update(eventId + '|' + organizationId).digest('hex')
}

/** Hash of token for storage (never store raw token). */
export function hashUndoToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

/** Verify client-supplied undo_token against stored hash. */
export function verifyUndoToken(undoToken: string, storedHash: string): boolean {
  return hashUndoToken(undoToken) === storedHash
}

export interface RecordFeedEventResult {
  eventId: string
  undoUntil: string | null
  undoToken: string | null
}

export async function recordFeedEvent(
  _supabase: SupabaseClient,
  input: RecordFeedEventInput
): Promise<RecordFeedEventResult> {
  const supabase = createServiceClient()
  const summary = truncateSummary(input.humanSummary)
  const now = new Date()
  let undoUntil: string | null = null
  let undoTokenHash: string | null = null
  let undoToken: string | null = null
  const ref = input.undoReference

  if (
    input.status === 'pending' &&
    ref?.referenceType &&
    ref?.referenceId
  ) {
    undoUntil = new Date(now.getTime() + UNDO_WINDOW_SECONDS * 1000).toISOString()
    const { data: insertData, error: insertError } = await supabase
      .from('execution_feed_events')
      .insert({
        organization_id: input.organizationId,
        source_type: input.sourceType,
        execution_event_id: input.executionEventId ?? null,
        run_id: input.runId ?? null,
        intent_id: input.intentId ?? null,
        subject_type: input.subjectType ?? null,
        subject_fingerprint: input.subjectFingerprint ?? null,
        human_summary: summary,
        machine_state: input.machineState ?? null,
        status: input.status,
        undo_until: undoUntil,
        reference_type: ref.referenceType,
        reference_id: ref.referenceId,
      })
      .select('id')
      .single()

    if (insertError) throw insertError
    const eventId = (insertData as { id: string }).id
    undoToken = computeUndoToken(eventId, input.organizationId)
    undoTokenHash = hashUndoToken(undoToken)
    await supabase
      .from('execution_feed_events')
      .update({ undo_token_hash: undoTokenHash })
      .eq('id', eventId)
    return { eventId, undoUntil, undoToken }
  }

  const { data, error } = await supabase
    .from('execution_feed_events')
    .insert({
      organization_id: input.organizationId,
      source_type: input.sourceType,
      execution_event_id: input.executionEventId ?? null,
      run_id: input.runId ?? null,
      intent_id: input.intentId ?? null,
      subject_type: input.subjectType ?? null,
      subject_fingerprint: input.subjectFingerprint ?? null,
      human_summary: summary,
      machine_state: input.machineState ?? null,
      status: input.status,
      undo_until: null,
      undo_token_hash: null,
      reference_type: ref?.referenceType ?? null,
      reference_id: ref?.referenceId ?? null,
    })
    .select('id')
    .single()

  if (error) throw error
  return { eventId: (data as { id: string }).id, undoUntil: null, undoToken: null }
}

/** Deterministic summary strings (no connector payloads, protocol facts only). */
export const FEED_SUMMARIES = {
  connector_queued: 'Preparing to update ticket status',
  connector_executed: 'Ticket status updated',
  connector_failed: 'Execution failed',
  connector_blocked_guardian: 'Execution paused by protocol safety',
  connector_blocked_scope: 'Execution paused by protocol safety',
  sidecar_step_done: 'Browser step completed on bound page',
  sidecar_manual_login: 'Waiting for user authentication',
  intent_fulfilled: 'Declared operation completed',
  intent_blocked: 'Execution paused by protocol safety',
  settlement_finalized: 'Outcome finalized',
  autopilot_routed: 'Autopilot enqueued action',
  undo_cancelled: 'Pending execution cancelled',
  skill_used: 'Using learned skill',
  skill_fallback: 'Skill failed; falling back to safe plan.',
} as const
