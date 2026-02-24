/**
 * UNIFIED EXECUTION ROUTER — Route plan to connectors / sidecar / runtime_node
 * Execution Reliability Contract (ERC): Uses unified idempotency key claiming
 */

import { createHash } from 'crypto'
import { createClient } from '@/lib/supabase/server'
import type { PlanEngineOutput, ExecutionPlane } from './plan/plan-engine'
import { enqueueConnectorExecution } from '@/lib/execution-connectors/execution-queue'
import { recordFeedEvent, FEED_SUMMARIES } from '@/lib/execution/feed-writer'
import { buildExecutionIdempotencyKey, isValidIdempotencyKey } from './idempotency'
import { claimIdempotencyKey } from './idempotency-claim'

export interface RoutePlanInput {
  organizationId: string
  subjectType: string
  subjectFingerprint: string
  executionEventId?: string | null
  plan: PlanEngineOutput
  connectionId?: string | null
  deviceId?: string | null
  /** When set (e.g. sidecar execute), use this as idempotency key for 60s dedupe. */
  requestIdempotencyKey?: string | null
  /** Deterministic plan hash for reproducibility */
  planHash?: string | null
}

export interface RoutePlanResult {
  routed: boolean
  plane: ExecutionPlane | null
  idempotencyKey: string
  manualLoginRequired: boolean
  error?: string
}

/**
 * Build idempotency key using unified ERC format.
 * Falls back to legacy format if requestIdempotencyKey is provided but invalid.
 */
function buildKeyForRouter(
  organizationId: string,
  subjectType: string,
  subjectFingerprint: string,
  executionEventId: string | null | undefined,
  actionKey: string,
  plane: ExecutionPlane,
  requestIdempotencyKey?: string | null,
  mode: string = 'next'
): string {
  // If provided key is valid, use it (sidecar execute provides its own)
  if (requestIdempotencyKey && isValidIdempotencyKey(requestIdempotencyKey)) {
    return requestIdempotencyKey
  }

  // Build unified ERC key
  return buildExecutionIdempotencyKey({
    orgId: organizationId,
    subjectType,
    subjectFingerprint,
    executionEventId: executionEventId ?? null,
    intentId: null,
    plane: plane as import('@/lib/execution/idempotency').ExecutionPlane,
    mode: mode as any,
    actionKeySequenceHash: actionKey ? createHash('sha256').update(actionKey).digest('hex').slice(0, 16) : null,
  })
}

/**
 * Route execution plan to the chosen plane with idempotency.
 */
export async function routeExecutionPlan(input: RoutePlanInput): Promise<RoutePlanResult> {
  const { organizationId, subjectType, subjectFingerprint, executionEventId, plan, connectionId, deviceId, requestIdempotencyKey } = input

  if (plan.plane === 'none') {
    return {
      routed: false,
      plane: null,
      idempotencyKey: '',
      manualLoginRequired: plan.manualLoginRequired,
    }
  }

  const step = plan.steps[0]
  if (!step) {
    return {
      routed: false,
      plane: null,
      idempotencyKey: '',
      manualLoginRequired: plan.manualLoginRequired,
    }
  }

  // Build unified ERC idempotency key
  const key = buildKeyForRouter(
    organizationId,
    subjectType,
    subjectFingerprint,
    executionEventId,
    step.actionKey,
    plan.plane,
    requestIdempotencyKey,
    'next' // Default mode for router (sidecar execute provides its own)
  )

  const supabase = await createClient()

  // Claim idempotency key before enqueueing (ERC requirement)
  const claimResult = await claimIdempotencyKey(supabase, organizationId, key, plan.plane)
  if (!claimResult.claimed) {
    // Already enqueued by another plane or retry
    return {
      routed: false,
      plane: plan.plane,
      idempotencyKey: key,
      manualLoginRequired: false,
      error: `already_enqueued_by_${claimResult.existingSource}`,
    }
  }

  if (plan.plane === 'connectors' && connectionId) {
    try {
      const queueId = await enqueueConnectorExecution({
        connectionId,
        executionEventId: executionEventId ?? null,
        actionKey: step.actionKey,
        idempotencyKey: key,
        requestIdempotencyKey: key, // ERC cross-plane key
        payloadJson: { ...step.payload, subjectType, subjectFingerprint },
        status: 'queued',
      })
      if (queueId) {
        await recordFeedEvent(supabase, {
          organizationId,
          sourceType: 'connector',
          executionEventId: executionEventId ?? null,
          subjectType,
          subjectFingerprint,
          humanSummary: FEED_SUMMARIES.connector_queued,
          status: 'pending',
          undoReference: { referenceType: 'connector_queue', referenceId: queueId },
        }).catch(() => {})
      }
      return { routed: true, plane: 'connectors', idempotencyKey: key, manualLoginRequired: false }
    } catch (e) {
      return {
        routed: false,
        plane: 'connectors',
        idempotencyKey: key,
        manualLoginRequired: false,
        error: (e as Error).message,
      }
    }
  }

  if ((plan.plane === 'sidecar' || plan.plane === 'runtime_node') && deviceId) {
    const tableKey = plan.plane === 'runtime_node' ? `desktop|${key}` : key
    const { data: existing } = await supabase
      .from('sidecar_plan_requests')
      .select('id')
      .eq('idempotency_key', tableKey)
      .maybeSingle()
    if (existing) {
      return { routed: false, plane: plan.plane, idempotencyKey: key, manualLoginRequired: false }
    }
    const { data: inserted } = await supabase
      .from('sidecar_plan_requests')
      .insert({
        organization_id: organizationId,
        device_id: deviceId,
        subject_type: subjectType,
        subject_fingerprint: subjectFingerprint,
        plan_json: { ...step.payload, _plane: plan.plane, _actionKey: step.actionKey },
        idempotency_key: tableKey,
        request_idempotency_key: key, // ERC cross-plane key
        status: 'pending',
      })
      .select('id')
      .single()
    const planRequestId = (inserted as { id: string } | null)?.id
    if (planRequestId) {
      await recordFeedEvent(supabase, {
        organizationId,
        sourceType: plan.plane === 'runtime_node' ? 'runtime' : 'sidecar',
        executionEventId: executionEventId ?? null,
        subjectType,
        subjectFingerprint,
        humanSummary: 'Browser step queued',
        status: 'pending',
        undoReference: { referenceType: 'sidecar_plan', referenceId: planRequestId },
      }).catch(() => {})
    }
    return { routed: true, plane: plan.plane, idempotencyKey: key, manualLoginRequired: false }
  }

  return {
    routed: false,
    plane: plan.plane,
    idempotencyKey: key,
    manualLoginRequired: plan.manualLoginRequired,
  }
}
