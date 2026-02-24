/**
 * GUARANTEED FINISH — Cron: process connector execution queue (retry failed actions).
 */

import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import {
  getAndLockDueQueueItemsWithThrottled,
  updateQueueStatus,
  nextRetryAt,
} from '@/lib/execution-connectors/execution-queue'
import { getMaxBehaviorModeForOrg } from '@/lib/network/behavior-modes'
import { getConnectorClient } from '@/lib/execution-connectors/registry'
import { findConnectorActionRecord, recordConnectorActionRecord } from '@/lib/execution-connectors/idempotency'
import { recordConnectorEvent } from '@/lib/execution-connectors/events'
import { incrementProtocolMetric } from '@/lib/invariants/metrics'
import { buildResultEnvelope } from '@/lib/execution/result-schema'
import { getScopesForConnection, isActionAllowedByScopes } from '@/lib/execution/scopes'
import { startRun, recordStep, finishRun } from '@/lib/execution/run-trail'
import { recordFeedEvent, FEED_SUMMARIES } from '@/lib/execution/feed-writer'
import { checkExecutionStatus } from '@/lib/execution/kill-switch'
import { checkBudgetExceeded } from '@/lib/execution/budgets'
import { shouldBlock, recordFailure, recordSuccess } from '@/lib/execution/circuit-breaker'
import { recordExecutionOutcome, isExecutionWithinSLO } from '@/lib/execution/slo'
import { isActionAllowedInSafeMode } from '@/lib/execution/safe-mode'
import { evaluateExecutionContract } from '@/lib/kernel/trust-kernel'
import { buildOperationalState } from '@/lib/standard/state-primitive'
import { getSystemProtocolMode } from '@/lib/guardian/mode'
import type { CanonicalAdapterAction } from '@/lib/execution-connectors/types'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const

export const dynamic = 'force-dynamic'

function isAuthError(error: string): boolean {
  const lower = (error || '').toLowerCase()
  return (
    lower.includes('401') ||
    lower.includes('unauthorized') ||
    lower.includes('invalid_grant') ||
    lower.includes('token') && (lower.includes('expired') || lower.includes('invalid'))
  )
}

function isTransientError(error: string): boolean {
  const lower = (error || '').toLowerCase()
  return (
    lower.includes('429') ||
    lower.includes('503') ||
    lower.includes('502') ||
    lower.includes('500') ||
    lower.includes('timeout') ||
    lower.includes('econnreset')
  )
}

function redactError(err: string): string {
  return err.replace(/token|secret|password|api[_-]?key/gi, '[REDACTED]').slice(0, 200)
}

export async function GET(request: Request) {
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return new Response('Unauthorized', { status: 401 })
  }

  const { items, throttledOrganizationIds } = await getAndLockDueQueueItemsWithThrottled(10)
  for (const orgId of throttledOrganizationIds) {
    await incrementProtocolMetric({ metricName: 'execution_connector_throttled_7d', organizationId: orgId })
  }
  
  // Check for stuck items (>10 min in queued/running)
  const supabase = createServiceClient()
  const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000)
  const { data: stuckItems } = await supabase
    .from('connector_execution_queue')
    .select('id, connection_id, organization_id, execution_event_id, action_key, created_at')
    .in('status', ['queued', 'running'])
    .lt('created_at', tenMinutesAgo.toISOString())
    .limit(50)
  
  for (const stuck of stuckItems || []) {
    await updateQueueStatus(stuck.id, 'failed', {
      lastErrorCode: 'stuck_timeout',
      detailJson: { reason: 'stuck_timeout', stuck_at: stuck.created_at },
    })
    
    // Create attention observation
    if (stuck.organization_id) {
      try {
        await supabase.from('attention_observations').insert({
          organization_id: stuck.organization_id,
          observation_type: 'execution_stuck',
          subject_type: 'execution',
          subject_fingerprint: stuck.id,
          detail_json: { queue_id: stuck.id, action_key: stuck.action_key },
          created_at: new Date().toISOString(),
        })
      } catch {
        // best-effort
      }
      
      // Feed event
      await recordFeedEvent(supabase, {
        organizationId: stuck.organization_id,
        sourceType: 'connector',
        executionEventId: stuck.execution_event_id ?? null,
        humanSummary: 'Execution delayed — system will retry safely.',
        status: 'info',
      }).catch(() => {})
    }
  }
  
  let processed = 0
  let succeeded = 0
  let failed = 0
  let blocked = 0

  for (const row of items) {
    processed++
    const payload = (row.payload_json || {}) as {
      action?: CanonicalAdapterAction
      params?: Record<string, unknown>
      closureBlock?: string
      executionEventId?: string
      receiptHash?: string
    }
    const action = payload.action
    const params = payload.params || {}

    if (!action) {
      const envelope = buildResultEnvelope({
        idempotencyKey: row.idempotency_key,
        plane: 'connectors',
        outcome: 'failed',
        action_key: row.action_key,
        execution_event_id: row.execution_event_id,
        detail: { reason: 'invalid_payload' },
      })
      await updateQueueStatus(row.id, 'failed', {
        lastErrorCode: 'invalid_payload',
        detailJson: envelope as unknown as Record<string, unknown>,
      })
      await recordConnectorEvent(row.connection_id, 'execute_fail', { ...envelope, outcome: 'failed' })
      failed++
      continue
    }

    const supabase = await createClient()

    const { data: connRow } = await supabase
      .from('org_connections')
      .select('organization_id, provider')
      .eq('id', row.connection_id)
      .single()
    const orgIdForRun = (connRow as { organization_id?: string; provider?: string } | null)?.organization_id
    const provider = (connRow as { provider?: string } | null)?.provider

    // TRUST KERNEL: Single enforcement point - must be called BEFORE execution
    // Note: For connector-execution, actions are already enqueued, but we still check kernel as safety measure
    if (orgIdForRun) {
      // Try to get operational state if execution event exists
      let operationalState = null
      if (row.execution_event_id) {
        try {
          const { data: event } = await supabase
            .from('execution_events')
            .select('subject_type, subject_fingerprint')
            .eq('execution_event_id', row.execution_event_id)
            .maybeSingle()
          if (event?.subject_type && event?.subject_fingerprint) {
            operationalState = await buildOperationalState({
              organizationId: orgIdForRun,
              subjectType: event.subject_type,
              subjectFingerprint: event.subject_fingerprint,
            })
          }
        } catch {
          // Best-effort; continue without operational state
        }
      }

      const { mode: guardianMode } = await getSystemProtocolMode()
      const kernelResult = await evaluateExecutionContract(supabase, {
        organizationId: orgIdForRun,
        operationalState,
        guardianMode,
        budgetMetric: 'actions_per_hour',
        plane: 'connectors',
        provider,
      })

      if (!kernelResult.allowed) {
        await updateQueueStatus(row.id, 'failed', {
          lastErrorCode: kernelResult.reasonCode || kernelResult.decisionCode,
          detailJson: { reason: kernelResult.decisionCode, detail: kernelResult.reason },
        })
        await recordFeedEvent(supabase, {
          organizationId: orgIdForRun,
          sourceType: 'connector',
          executionEventId: row.execution_event_id ?? null,
          humanSummary: `Execution paused — ${kernelResult.reason}`,
          status: 'blocked',
        }).catch(() => {})
        blocked++
        continue
      }

      // Check safe mode (destructive actions blocked) - separate from kernel
      if (!isActionAllowedInSafeMode(row.action_key)) {
        await updateQueueStatus(row.id, 'failed', {
          lastErrorCode: 'safe_mode_blocked',
          detailJson: { reason: 'safe_mode_blocked', decision: 'blocked_safe_mode' },
        })
        await recordFeedEvent(supabase, {
          organizationId: orgIdForRun,
          sourceType: 'connector',
          executionEventId: row.execution_event_id ?? null,
          humanSummary: 'Execution paused — safe mode enabled.',
          status: 'blocked',
        }).catch(() => {})
        blocked++
        continue
      }
    }

    const scopes = await getScopesForConnection(supabase, row.connection_id)
    if (!isActionAllowedByScopes('connectors', row.action_key, scopes)) {
      if (orgIdForRun) await incrementProtocolMetric({ metricName: 'execution_blocked_missing_scope_7d', organizationId: orgIdForRun })
      const envelope = buildResultEnvelope({
        idempotencyKey: row.idempotency_key,
        plane: 'connectors',
        outcome: 'failed',
        action_key: row.action_key,
        execution_event_id: row.execution_event_id,
        detail: { reason: 'missing_scope_binding' },
      })
      await updateQueueStatus(row.id, 'failed', {
        lastErrorCode: 'missing_scope_binding',
        detailJson: envelope as unknown as Record<string, unknown>,
      })
      if (orgIdForRun) {
        await recordFeedEvent(supabase, {
          organizationId: orgIdForRun,
          sourceType: 'connector',
          executionEventId: row.execution_event_id ?? null,
          runId: null,
          subjectType: (payload as { subjectType?: string }).subjectType ?? undefined,
          subjectFingerprint: (payload as { subjectFingerprint?: string }).subjectFingerprint ?? undefined,
          humanSummary: FEED_SUMMARIES.connector_blocked_scope,
          status: 'blocked',
        }).catch(() => {})
      }
      failed++
      continue
    }

    const existing = await findConnectorActionRecord(row.connection_id, row.idempotency_key)
    if (existing) {
      const outcome = existing.outcome === 'completed' ? 'succeeded' : 'failed'
      const envelope = buildResultEnvelope({
        idempotencyKey: row.idempotency_key,
        plane: 'connectors',
        outcome: outcome as 'succeeded' | 'failed',
        action_key: row.action_key,
        execution_event_id: row.execution_event_id,
        detail: { idempotent: true },
      })
      await updateQueueStatus(row.id, outcome as 'succeeded' | 'failed', {
        detailJson: envelope as unknown as Record<string, unknown>,
      })
      if (existing.outcome === 'completed') succeeded++
      else failed++
      continue
    }

    const client = await getConnectorClient(row.connection_id)
    if (!client) {
      const envelope = buildResultEnvelope({
        idempotencyKey: row.idempotency_key,
        plane: 'connectors',
        outcome: 'failed',
        action_key: row.action_key,
        execution_event_id: row.execution_event_id,
        detail: { reason: 'no_client' },
      })
      await updateQueueStatus(row.id, 'failed', {
        lastErrorCode: 'no_client',
        detailJson: envelope as unknown as Record<string, unknown>,
      })
      failed++
      continue
    }

    const executionEventId = payload.executionEventId ?? row.execution_event_id ?? null
    let runId: string | null = null
    if (orgIdForRun) {
      try {
        runId = await startRun(supabase, {
          orgId: orgIdForRun,
          executionEventId,
          plane: 'connectors',
          idempotencyKey: row.idempotency_key,
          requestIdempotencyKey: row.request_idempotency_key ?? null, // ERC cross-plane key
        })
      } catch {
        runId = null
      }
    }

    try {
      const result = await client.executeAction(action, params, {
        executionEventId: payload.executionEventId ?? undefined,
        receiptHash: payload.receiptHash ?? undefined,
        closureBlock: payload.closureBlock ?? undefined,
      })

      if (runId) {
        try {
          await recordStep(supabase, {
            runId,
            stepIndex: 0,
            actionKey: row.action_key,
            provider: null,
            resultStatus: result.success ? 'succeeded' : 'failed',
            safeDetail: result.success ? { externalId: result.externalId ?? undefined } : { error: redactError(result.error || 'unknown') },
          })
        } catch {
          /* ignore */
        }
      }

      if (result.success) {
        if (runId) {
          try {
            await finishRun(supabase, { runId, status: 'succeeded' })
          } catch {
            /* ignore */
          }
        }
        await recordConnectorActionRecord({
          connectionId: row.connection_id,
          idempotencyKey: row.idempotency_key,
          executionEventId: payload.executionEventId ?? null,
          receiptHash: payload.receiptHash ?? null,
          actionKey: row.action_key,
          externalRecordId: result.externalId ?? null,
          outcome: 'completed',
          detail: row.action_key === 'repair_drift' ? { repair_outcome: 'repaired' } : {},
        })
        const envelope = buildResultEnvelope({
          idempotencyKey: row.idempotency_key,
          plane: 'connectors',
          outcome: 'succeeded',
          action_key: row.action_key,
          execution_event_id: payload.executionEventId ?? null,
          receipt_hash: payload.receiptHash ?? null,
          detail: { externalId: result.externalId ?? undefined },
        })
        await recordConnectorEvent(row.connection_id, 'execute_ok', { action, source: 'cron_retry', ...envelope })
        await updateQueueStatus(row.id, 'succeeded', { detailJson: envelope as unknown as Record<string, unknown> })
        // Record success for circuit breaker
        if (orgIdForRun && provider) {
          await recordSuccess(supabase, orgIdForRun, provider).catch(() => {})
        }
        // Record execution outcome for SLO tracking
        if (orgIdForRun) {
          await recordExecutionOutcome(orgIdForRun, true).catch(() => {})
        }
        succeeded++
        await incrementProtocolMetric({ metricName: 'execution_connector_ok_7d' })
        if (row.action_key === 'repair_drift') {
          await incrementProtocolMetric({ metricName: 'repairs_succeeded_7d' })
        }
        if (orgIdForRun) {
          await recordFeedEvent(supabase, {
            organizationId: orgIdForRun,
            sourceType: 'connector',
            executionEventId: payload.executionEventId ?? row.execution_event_id ?? null,
            runId,
            subjectType: (payload as { subjectType?: string }).subjectType ?? undefined,
            subjectFingerprint: (payload as { subjectFingerprint?: string }).subjectFingerprint ?? undefined,
            humanSummary: FEED_SUMMARIES.connector_executed,
            status: 'executed',
          }).catch(() => {})
        }
      } else {
        const err = result.error || 'unknown'
        if (isAuthError(err)) {
          const envelope = buildResultEnvelope({
            idempotencyKey: row.idempotency_key,
            plane: 'connectors',
            outcome: 'blocked_needs_reauth',
            action_key: row.action_key,
            execution_event_id: row.execution_event_id,
            detail: { reason: 'needs_reauth' },
          })
          await supabase
            .from('org_connections')
            .update({
              status: 'needs_reauth',
              last_error_code: redactError(err),
              last_block_reason: 'Reconnect this provider to finish pending items.',
              updated_at: new Date().toISOString(),
            })
            .eq('id', row.connection_id)
          await recordConnectorEvent(row.connection_id, 'execute_fail', { reason: 'needs_reauth', action, ...envelope })
          await updateQueueStatus(row.id, 'blocked_needs_reauth', {
            lastErrorCode: redactError(err),
            detailJson: envelope as unknown as Record<string, unknown>,
          })
          if (runId) {
            try {
              await finishRun(supabase, { runId, status: 'failed', lastErrorCode: 'needs_reauth' })
            } catch {
              /* ignore */
            }
          }
          blocked++
        } else if (isTransientError(err) && row.attempts < row.max_attempts) {
          const { data: connRow } = await supabase.from('org_connections').select('organization_id').eq('id', row.connection_id).single()
          const orgId = (connRow as { organization_id?: string } | null)?.organization_id
          const behaviorMode = orgId ? await getMaxBehaviorModeForOrg(supabase, orgId) : undefined
          const next = nextRetryAt(row.attempts, behaviorMode)
          const envelope = buildResultEnvelope({
            idempotencyKey: row.idempotency_key,
            plane: 'connectors',
            outcome: 'failed',
            action_key: row.action_key,
            execution_event_id: row.execution_event_id,
            detail: { reason: 'transient', nextRetryAt: next },
          })
          await updateQueueStatus(row.id, 'queued', {
            lastErrorCode: redactError(err),
            nextRetryAt: next,
            detailJson: envelope as unknown as Record<string, unknown>,
          })
          
          // Record failure for circuit breaker (transient errors)
          if (orgIdForRun && provider) {
            await recordFailure(supabase, orgIdForRun, provider, redactError(err)).catch(() => {})
          }
          
          // Backoff transparency: feed event showing retry time
          if (orgId) {
            const retryMinutes = Math.ceil((new Date(next).getTime() - Date.now()) / (60 * 1000))
            const retrySummary = retryMinutes > 0 
              ? `Retry scheduled in ~${retryMinutes} min.`
              : 'Retry scheduled soon.'
            await recordFeedEvent(supabase, {
              organizationId: orgId,
              sourceType: 'connector',
              executionEventId: row.execution_event_id ?? null,
              humanSummary: retrySummary,
              status: 'info',
            }).catch(() => {})
          }
          
          if (runId) {
            try {
              await finishRun(supabase, { runId, status: 'failed', lastErrorCode: redactError(err) })
            } catch {
              /* ignore */
            }
          }
        } else {
          const envelope = buildResultEnvelope({
            idempotencyKey: row.idempotency_key,
            plane: 'connectors',
            outcome: 'failed',
            action_key: row.action_key,
            execution_event_id: row.execution_event_id,
            detail: { error: redactError(err) },
          })
          await updateQueueStatus(row.id, 'failed', {
            lastErrorCode: redactError(err),
            detailJson: envelope as unknown as Record<string, unknown>,
          })
          if (runId) {
            try {
              await finishRun(supabase, { runId, status: 'failed', lastErrorCode: redactError(err) })
            } catch {
              /* ignore */
            }
          }
          await recordConnectorEvent(row.connection_id, 'execute_fail', { action, error_code: redactError(err), ...envelope })
          // Record execution outcome for SLO tracking
          if (orgIdForRun) {
            await recordExecutionOutcome(orgIdForRun, false).catch(() => {})
          }
          failed++
          await incrementProtocolMetric({ metricName: 'execution_connector_fail_7d' })
          if (orgIdForRun) {
            await recordFeedEvent(supabase, {
              organizationId: orgIdForRun,
              sourceType: 'connector',
              executionEventId: row.execution_event_id ?? null,
              runId,
              subjectType: (payload as { subjectType?: string }).subjectType ?? undefined,
              subjectFingerprint: (payload as { subjectFingerprint?: string }).subjectFingerprint ?? undefined,
              humanSummary: FEED_SUMMARIES.connector_failed,
              status: 'failed',
            }).catch(() => {})
          }
        }
      }
    } catch (e) {
      const err = e instanceof Error ? e.message : String(e)
      if (isAuthError(err)) {
        const envelope = buildResultEnvelope({
          idempotencyKey: row.idempotency_key,
          plane: 'connectors',
          outcome: 'blocked_needs_reauth',
          action_key: row.action_key,
          execution_event_id: row.execution_event_id,
          detail: { reason: 'needs_reauth' },
        })
        await supabase
          .from('org_connections')
          .update({
            status: 'needs_reauth',
            last_error_code: redactError(err),
            last_block_reason: 'Reconnect this provider to finish pending items.',
            updated_at: new Date().toISOString(),
          })
          .eq('id', row.connection_id)
        await updateQueueStatus(row.id, 'blocked_needs_reauth', {
          lastErrorCode: redactError(err),
          detailJson: envelope as unknown as Record<string, unknown>,
        })
        if (runId) {
          try {
            await finishRun(supabase, { runId, status: 'failed', lastErrorCode: 'needs_reauth' })
          } catch {
            /* ignore */
          }
        }
        blocked++
      } else if (isTransientError(err) && row.attempts < row.max_attempts) {
        const supabaseCatch = await createClient()
        const { data: connRow } = await supabaseCatch.from('org_connections').select('organization_id').eq('id', row.connection_id).single()
        const orgId = (connRow as { organization_id?: string } | null)?.organization_id
        const behaviorMode = orgId ? await getMaxBehaviorModeForOrg(supabaseCatch, orgId) : undefined
        const next = nextRetryAt(row.attempts, behaviorMode)
        await updateQueueStatus(row.id, 'queued', {
          lastErrorCode: redactError(err),
          nextRetryAt: next,
        })
        
        // Backoff transparency: feed event showing retry time
        if (orgId) {
          const retryMinutes = Math.ceil((new Date(next).getTime() - Date.now()) / (60 * 1000))
          const retrySummary = retryMinutes > 0 
            ? `Retry scheduled in ~${retryMinutes} min.`
            : 'Retry scheduled soon.'
          await recordFeedEvent(supabaseCatch, {
            organizationId: orgId,
            sourceType: 'connector',
            executionEventId: row.execution_event_id ?? null,
            humanSummary: retrySummary,
            status: 'info',
          }).catch(() => {})
        }
        
        if (runId) {
          try {
            await finishRun(supabase, { runId, status: 'failed', lastErrorCode: redactError(err) })
          } catch {
            /* ignore */
          }
        }
      } else {
        const envelope = buildResultEnvelope({
          idempotencyKey: row.idempotency_key,
          plane: 'connectors',
          outcome: 'failed',
          action_key: row.action_key,
          execution_event_id: row.execution_event_id,
          detail: { error: redactError(err) },
        })
          await updateQueueStatus(row.id, 'failed', {
            lastErrorCode: redactError(err),
            detailJson: envelope as unknown as Record<string, unknown>,
          })
          // Record failure for circuit breaker (permanent failures)
          if (orgIdForRun && provider) {
            await recordFailure(supabase, orgIdForRun, provider, redactError(err)).catch(() => {})
          }
          // Record execution outcome for SLO tracking
          if (orgIdForRun) {
            await recordExecutionOutcome(orgIdForRun, false).catch(() => {})
          }
          if (runId) {
            try {
              await finishRun(supabase, { runId, status: 'failed', lastErrorCode: redactError(err) })
            } catch {
              /* ignore */
            }
          }
          failed++
        await incrementProtocolMetric({ metricName: 'execution_connector_fail_7d' })
      }
    }
  }

  return Response.json({
    ok: true,
    processed,
    succeeded,
    failed,
    blocked,
  })
}
