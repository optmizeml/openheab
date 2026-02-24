/**
 * V8 — Execution Metrics Recording
 * Record metrics for all executions
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { recordExecutionMetric } from '@/lib/observability/v8-metrics'

/**
 * Record browser execution metric
 */
export async function recordBrowserExecution(
  supabase: SupabaseClient,
  organizationId: string,
  executionId: string,
  durationMs: number,
  success: boolean,
  failureReason?: string
): Promise<void> {
  await recordExecutionMetric(supabase, organizationId, {
    execution_id: executionId,
    plane: 'browser',
    duration_ms: durationMs,
    success,
    failure_reason: failureReason,
  })
}

/**
 * Record runtime execution metric
 */
export async function recordRuntimeExecution(
  supabase: SupabaseClient,
  organizationId: string,
  executionId: string,
  durationMs: number,
  success: boolean,
  failureReason?: string
): Promise<void> {
  await recordExecutionMetric(supabase, organizationId, {
    execution_id: executionId,
    plane: 'runtime',
    duration_ms: durationMs,
    success,
    failure_reason: failureReason,
  })
}

/**
 * Record connector execution metric
 */
export async function recordConnectorExecution(
  supabase: SupabaseClient,
  organizationId: string,
  executionId: string,
  durationMs: number,
  success: boolean,
  failureReason?: string
): Promise<void> {
  await recordExecutionMetric(supabase, organizationId, {
    execution_id: executionId,
    plane: 'connectors',
    duration_ms: durationMs,
    success,
    failure_reason: failureReason,
  })
}
