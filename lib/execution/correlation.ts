/**
 * EXECUTION CORRELATION — Link runs, feed events, and guarantees
 *
 * Execution Reliability Contract (ERC): Ensures all execution artifacts
 * reference the same logical attempt via idempotency key.
 * No PII. No org_id in public output.
 */

import type { SupabaseClient } from '@supabase/supabase-js'

export interface FeedWithExecutionInput {
  executionEventId: string
  runId?: string | null
  approvalId?: string | null
  /** Internal: used to target feed rows; not exposed in any public response. */
  organizationId: string
}

/**
 * Best-effort: correlate feed events with execution (set execution_event_id / run_id).
 * Safe to call when execution_event_id is present; no-op or best-effort update in try/catch.
 */
export async function correlateFeedWithExecution(
  supabase: SupabaseClient,
  input: FeedWithExecutionInput
): Promise<void> {
  const { executionEventId, runId, organizationId } = input
  try {
    const { data: rows } = await supabase
      .from('execution_feed_events')
      .select('id')
      .eq('organization_id', organizationId)
      .is('execution_event_id', null)
      .order('created_at', { ascending: false })
      .limit(1)
    if (rows?.length && rows[0]) {
      await supabase
        .from('execution_feed_events')
        .update({
          execution_event_id: executionEventId,
          ...(runId != null ? { run_id: runId } : {}),
        })
        .eq('id', (rows[0] as { id: string }).id)
    }
  } catch {
    // Best-effort; do not throw
  }
}

export interface CorrelationInput {
  runId?: string | null
  feedEventId?: string | null
  idempotencyKey?: string | null
  referenceType?: 'connector_queue' | 'sidecar_plan' | 'execution_run' | null
  referenceId?: string | null
}

/**
 * Correlate execution artifacts (runs, feed events, guarantees).
 * Updates records to reference each other via idempotency key.
 */
export async function correlateExecution(
  supabase: SupabaseClient,
  orgId: string,
  input: CorrelationInput
): Promise<void> {
  const { runId, feedEventId, idempotencyKey, referenceType, referenceId } = input

  if (!idempotencyKey) return

  // Update execution_runs with idempotency key if runId provided
  if (runId) {
    try {
      await supabase
        .from('execution_runs')
        .update({
          request_idempotency_key: idempotencyKey,
          idempotency_key: idempotencyKey, // Also update legacy column if exists
        })
        .eq('id', runId)
    } catch { /* Best-effort */ }
  }

  // Update feed events with run_id if both provided
  if (feedEventId && runId) {
    try {
      await supabase
        .from('execution_feed_events')
        .update({ run_id: runId })
        .eq('id', feedEventId)
    } catch { /* Best-effort */ }
  }

  // Update execution_idempotency_keys with run_id
  if (runId) {
    try {
      await supabase
        .from('execution_idempotency_keys')
        .update({ run_id: runId })
        .eq('organization_id', orgId)
        .eq('idempotency_key', idempotencyKey)
    } catch { /* Best-effort */ }
  }
}
