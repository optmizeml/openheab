/**
 * Deterministic execution envelope around routeExecutionPlan().
 * Single entry point: validate guardian, circuit, then execute; write proof; trigger authority compression.
 * Do not call routeExecutionPlan() directly from routes — use safeExecute().
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import type { RoutePlanInput, RoutePlanResult } from './router'
import { routeExecutionPlan } from './router'
import { getSystemProtocolMode } from '@/lib/guardian/mode'
import { isCircuitOpen } from '@/lib/v12_3/system-circuit-breaker'
import { correlateFeedWithExecution } from './correlation'

export type SafeExecuteContext = {
  /** Optional: pass service client for cron/background; otherwise createClient() is used. */
  supabase?: SupabaseClient | null
  /** Optional: circuit key; default derived from organizationId:subjectType. */
  circuitKey?: string | null
}

/** Deterministic result shape for callers (no secrets/forbidden keys). */
export type SafeExecuteResult = RoutePlanResult & {
  ok: boolean
  status: 'routed' | 'blocked' | 'guardian_halted' | 'circuit_open' | 'error'
  execution_event_id?: string
  approval_id?: string
  message?: string
  reasonCode?: string
}

/**
 * Validate guardian: do not execute if protocol halted.
 */
async function validateGuardian(): Promise<{ allowed: boolean; error?: string }> {
  try {
    const { mode } = await getSystemProtocolMode()
    if (mode === 'halted') {
      return { allowed: false, error: 'guardian_halted' }
    }
    return { allowed: true }
  } catch {
    return { allowed: true }
  }
}

/**
 * Validate circuit: do not execute if circuit is open for this key.
 */
function validateCircuit(circuitKey: string): { allowed: boolean; error?: string } {
  if (isCircuitOpen(circuitKey)) {
    return { allowed: false, error: 'circuit_open' }
  }
  return { allowed: true }
}

/**
 * Single entry point for all execution. Validates guardian and circuit, calls routeExecutionPlan(),
 * then on success triggers proof correlation and authority compression (fire-and-forget).
 */
function toStatus(result: RoutePlanResult, guardianError?: string, circuitError?: string): SafeExecuteResult['status'] {
  if (guardianError) return 'guardian_halted'
  if (circuitError) return 'circuit_open'
  if (result.error) return 'blocked'
  if (result.routed) return 'routed'
  return 'error'
}

export async function safeExecute(
  input: RoutePlanInput,
  context: SafeExecuteContext = {}
): Promise<SafeExecuteResult> {
  const circuitKey = context.circuitKey ?? `${input.organizationId}:${input.subjectType}`

  const guardian = await validateGuardian()
  if (!guardian.allowed) {
    const base: RoutePlanResult = {
      routed: false,
      plane: null,
      idempotencyKey: '',
      manualLoginRequired: false,
      error: guardian.error,
    }
    return {
      ...base,
      ok: false,
      status: 'guardian_halted',
      message: 'Protocol safety halted',
      reasonCode: guardian.error,
    }
  }

  const circuit = validateCircuit(circuitKey)
  if (!circuit.allowed) {
    const base: RoutePlanResult = {
      routed: false,
      plane: input.plan.plane,
      idempotencyKey: '',
      manualLoginRequired: false,
      error: circuit.error,
    }
    return {
      ...base,
      ok: false,
      status: 'circuit_open',
      message: 'Circuit open',
      reasonCode: circuit.error,
    }
  }

  const result = await routeExecutionPlan(input)

  if (result.routed && input.executionEventId) {
    try {
      const supabase = context.supabase ?? (await import('@/lib/supabase/server')).createClient()
      const { recordFeedEvent, FEED_SUMMARIES } = await import('@/lib/execution/feed-writer')
      await recordFeedEvent(supabase, {
        organizationId: input.organizationId,
        sourceType: 'intent',
        executionEventId: input.executionEventId,
        subjectType: input.subjectType,
        subjectFingerprint: input.subjectFingerprint,
        humanSummary: FEED_SUMMARIES.intent_fulfilled,
        status: 'executed',
      })
      await correlateFeedWithExecution(supabase, {
        executionEventId: input.executionEventId,
        organizationId: input.organizationId,
      })
    } catch {
      // Non-fatal: proof/feed best-effort
    }
  }

  const status = toStatus(result)
  return {
    ...result,
    ok: result.routed && !result.error,
    status,
    execution_event_id: input.executionEventId ?? undefined,
    message: result.routed ? undefined : (result.error ?? 'Execution blocked'),
    reasonCode: result.error,
  }
}
