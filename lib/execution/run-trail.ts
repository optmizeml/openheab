/**
 * Phase 43 — Execution proof trail. Audit-grade what ran, why; no PII in safe_detail_json.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { sanitizeExecutionDetail } from '@/lib/execution/result-schema'
import type { ExecutionPlane } from '@/lib/execution/plan/plan-engine'

export type RunStatus = 'running' | 'succeeded' | 'failed' | 'skipped'
export type StepResultStatus = 'pending' | 'succeeded' | 'failed' | 'skipped'

/**
 * Start an execution run. Returns run_id.
 */
export async function startRun(
  supabase: SupabaseClient,
  params: {
    orgId: string
    executionEventId: string | null
    plane: ExecutionPlane
    idempotencyKey?: string | null
    requestIdempotencyKey?: string | null // ERC cross-plane key
    planHash?: string | null
  }
): Promise<string> {
  const { data, error } = await supabase
    .from('execution_runs')
    .insert({
      org_id: params.orgId,
      execution_event_id: params.executionEventId ?? null,
      plane: params.plane,
      status: 'running',
      idempotency_key: params.idempotencyKey ?? null,
      request_idempotency_key: params.requestIdempotencyKey ?? null, // ERC cross-plane key
      plan_hash: params.planHash ?? null,
    })
    .select('id')
    .single()
  if (error) throw error
  return (data as { id: string }).id
}

/**
 * Record one step. safe_detail_json is sanitized (no PII).
 */
export async function recordStep(
  supabase: SupabaseClient,
  params: {
    runId: string
    stepIndex: number
    actionKey: string
    provider?: string | null
    resultStatus: StepResultStatus
    safeDetail: Record<string, unknown>
  }
): Promise<void> {
  const safe = sanitizeExecutionDetail(params.safeDetail)
  await supabase.from('execution_run_steps').insert({
    run_id: params.runId,
    step_index: params.stepIndex,
    action_key: params.actionKey,
    provider: params.provider ?? null,
    result_status: params.resultStatus,
    safe_detail_json: safe,
  })
}

/**
 * Finish run and optionally append evidence_ledger entry.
 */
export async function finishRun(
  supabase: SupabaseClient,
  params: {
    runId: string
    status: RunStatus
    lastErrorCode?: string | null
  }
): Promise<void> {
  const now = new Date().toISOString()
  await supabase
    .from('execution_runs')
    .update({
      status: params.status,
      finished_at: now,
      last_error_code: params.lastErrorCode ?? null,
    })
    .eq('id', params.runId)

  if (params.status === 'succeeded') {
    try {
      const { appendEvidenceLedgerEntry } = await import('@/lib/rrl/evidence-ledger')
      const { data: run } = await supabase
        .from('execution_runs')
        .select('org_id, plane, execution_event_id')
        .eq('id', params.runId)
        .single()
      if (run) {
        const r = run as { org_id: string; plane: string; execution_event_id: string | null }
        await appendEvidenceLedgerEntry({
          organizationId: r.org_id,
          recordType: 'execution',
          referenceId: params.runId,
          payload: {
            plane: r.plane,
            execution_event_id: r.execution_event_id,
            run_id: params.runId,
            finished_at: now,
          },
        })
      }
    } catch {
      // best-effort
    }
  }
}
