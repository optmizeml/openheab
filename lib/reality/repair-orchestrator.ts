/**
 * REALITY — Repair orchestrator: choose plane and enqueue with idempotency
 * Integrates with plan-engine: when drift detected, build plan and route via execution router.
 */

import type { DiffResult, RepairPlane } from './diff-engine'
import { createClient } from '@/lib/supabase/server'
import { computeExecutionPlan } from '@/lib/execution/plan/plan-engine'
import { safeExecute } from '@/lib/execution/safe-execute'
import { getSystemProtocolMode } from '@/lib/guardian/mode'
import { incrementProtocolMetric } from '@/lib/invariants/metrics'
import { getScopesForConnection, getScopesForDevice, isPlaneAllowedByScopes, type ExecutionPlane as ScopesExecutionPlane } from '@/lib/execution/scopes'
import { pickSkill } from '@/lib/skills/picker'
import { instantiatePlanFromSkill } from '@/lib/skills/instantiate'
import { evaluateExecutionContract } from '@/lib/kernel/trust-kernel'
import type { ExecutionPlane } from '@/lib/execution/plan/plan-engine'

export interface RepairInput {
  organizationId: string
  deviceId?: string
  subjectType: string
  subjectFingerprint: string
  diffResult: DiffResult
  connectionId?: string
  payload?: Record<string, unknown>
}

const IDEMPOTENCY_PREFIX = 'repair'

function idempotencyKey(input: RepairInput): string {
  const parts = [
    IDEMPOTENCY_PREFIX,
    input.organizationId,
    input.subjectType,
    input.subjectFingerprint,
    input.diffResult.recommendedRepairPlane ?? 'none',
    input.connectionId ?? input.deviceId ?? '',
  ].filter(Boolean)
  return parts.join('|')
}

/**
 * Enqueue repair to the appropriate plane; same inputs => no duplicate enqueues.
 */
export async function enqueueRepair(input: RepairInput): Promise<{
  enqueued: boolean
  plane: RepairPlane | null
  idempotencyKey: string
}> {
  const key = idempotencyKey(input)
  if (!input.diffResult.repairAllowed || !input.diffResult.recommendedRepairPlane) {
    return { enqueued: false, plane: null, idempotencyKey: key }
  }

  const plane = input.diffResult.recommendedRepairPlane
  const supabase = await createClient()

  if (plane === 'cloud' && input.connectionId) {
    const { data: existing } = await supabase
      .from('connector_execution_queue')
      .select('id')
      .eq('connection_id', input.connectionId)
      .eq('idempotency_key', key)
      .maybeSingle()
    if (existing) {
      return { enqueued: false, plane, idempotencyKey: key }
    }
    await supabase.from('connector_execution_queue').insert({
      connection_id: input.connectionId,
      idempotency_key: key,
      action_key: 'repair_drift',
      payload_json: input.payload ?? {},
      status: 'queued',
    })
    return { enqueued: true, plane, idempotencyKey: key }
  }

  if (plane === 'browser' && input.deviceId) {
    const { data: existing } = await supabase
      .from('sidecar_plan_requests')
      .select('id')
      .eq('idempotency_key', key)
      .maybeSingle()
    if (existing) {
      return { enqueued: false, plane, idempotencyKey: key }
    }
    await supabase.from('sidecar_plan_requests').insert({
      organization_id: input.organizationId,
      device_id: input.deviceId,
      subject_type: input.subjectType,
      subject_fingerprint: input.subjectFingerprint,
      plan_json: input.payload ?? {},
      idempotency_key: key,
      status: 'pending',
    })
    return { enqueued: true, plane, idempotencyKey: key }
  }

  if (plane === 'desktop' && input.deviceId) {
    const { data: existing } = await supabase
      .from('sidecar_plan_requests')
      .select('id')
      .eq('idempotency_key', `desktop|${key}`)
      .maybeSingle()
    if (existing) {
      return { enqueued: false, plane, idempotencyKey: key }
    }
    await supabase.from('sidecar_plan_requests').insert({
      organization_id: input.organizationId,
      device_id: input.deviceId,
      subject_type: input.subjectType,
      subject_fingerprint: input.subjectFingerprint,
      plan_json: { ...(input.payload ?? {}), _plane: 'desktop' },
      idempotency_key: `desktop|${key}`,
      status: 'pending',
    })
    return { enqueued: true, plane, idempotencyKey: key }
  }

  return { enqueued: false, plane, idempotencyKey: key }
}

/**
 * When drift is detected and repair is allowed: use plan-engine to compute plan and route it.
 * Caller should pass current OperationalState (e.g. from buildOperationalState) and the diff result.
 */
const PLANES: ScopesExecutionPlane[] = ['connectors', 'sidecar', 'runtime_node']

export async function enqueueRepairViaPlanEngine(params: {
  organizationId: string
  subjectType: string
  subjectFingerprint: string
  operational: import('@/lib/standard/state-primitive').OperationalState
  diffResult: DiffResult
  connectionId?: string | null
  deviceId?: string | null
  runtimeNodeAvailable?: boolean
  payload?: Record<string, unknown>
}): Promise<{ enqueued: boolean; plane: RepairPlane | null; idempotencyKey: string; manualLoginRequired?: boolean }> {
  const supabase = await createClient()
  let scopeAllowedPlanes: ExecutionPlane[] | undefined
  if (params.connectionId) {
    const bindings = await getScopesForConnection(supabase, params.connectionId)
    scopeAllowedPlanes = PLANES.filter((p) => isPlaneAllowedByScopes(p, bindings))
  } else if (params.deviceId) {
    const bindings = await getScopesForDevice(
      supabase,
      params.organizationId,
      params.deviceId,
      !!params.runtimeNodeAvailable
    )
    scopeAllowedPlanes = PLANES.filter((p) => isPlaneAllowedByScopes(p, bindings))
  }

  // TRUST KERNEL: Single enforcement point - must be called BEFORE planning
  const { mode } = await getSystemProtocolMode()
  const kernelResult = await evaluateExecutionContract(supabase, {
    organizationId: params.organizationId,
    operationalState: params.operational,
    guardianMode: mode,
    budgetMetric: 'actions_per_hour',
    plane: params.connectionId ? 'connectors' : params.deviceId ? 'sidecar' : 'runtime_node',
    provider: undefined, // Will be determined per action
  })

  if (!kernelResult.allowed) {
    // Kernel blocked execution
    if (kernelResult.decisionCode === 'skipped_by_contract') {
      await incrementProtocolMetric({ metricName: 'repairs_blocked_by_contract_7d' })
    }
    return {
      enqueued: false,
      plane: null,
      idempotencyKey: '',
      manualLoginRequired: false,
    }
  }

  const scopeBindings = [
    ...(params.connectionId ? await getScopesForConnection(supabase, params.connectionId) : []),
    ...(params.deviceId
      ? await getScopesForDevice(supabase, params.organizationId, params.deviceId, !!params.runtimeNodeAvailable)
      : []),
  ]
  const availablePlanes = scopeAllowedPlanes ?? []

  const skillPick =
    availablePlanes.length > 0
      ? await pickSkill(supabase, {
          orgId: params.organizationId,
          subjectType: params.subjectType,
          triggerState: 'repair_drift',
          desiredState: 'completed',
          scopes: scopeBindings,
          availablePlanes,
        })
      : null

  let plan = null as Awaited<ReturnType<typeof computeExecutionPlan>> | null
  if (skillPick) {
    const instantiated = instantiatePlanFromSkill({
      skill: skillPick.skill,
      subjectFingerprint: params.subjectFingerprint,
      executionEventId: params.operational.proof?.execution_event_id,
      connectionId: params.connectionId ?? undefined,
      deviceId: params.deviceId ?? undefined,
    })
    if (
      instantiated.plane !== 'none' &&
      !instantiated.manualLoginRequired &&
      instantiated.steps.length > 0
    ) {
      plan = instantiated
    }
  }
  if (!plan) {
    plan = await computeExecutionPlan({
      operational: params.operational,
      guardianMode: kernelResult.guardianMode,
      organizationId: params.organizationId,
      connectionId: params.connectionId,
      deviceId: params.deviceId,
      runtimeNodeAvailable: params.runtimeNodeAvailable,
      diffResult: params.diffResult,
      scopeAllowedPlanes,
    })
  }

  const planeMap = {
    connectors: 'cloud' as RepairPlane,
    sidecar: 'browser' as RepairPlane,
    runtime_node: 'desktop' as RepairPlane,
    none: null,
  }
  const repairPlane = planeMap[plan.plane]

  if (plan.plane === 'none') {
    if (plan.reason === 'assumed_or_must_rely_or_irreversible') {
      await incrementProtocolMetric({ metricName: 'repairs_blocked_by_contract_7d' })
    }
    if (plan.reason === 'missing_scope_binding') {
      await incrementProtocolMetric({ metricName: 'execution_blocked_missing_scope_7d', organizationId: params.organizationId })
    }
    return {
      enqueued: false,
      plane: repairPlane,
      idempotencyKey: '',
      manualLoginRequired: plan.manualLoginRequired,
    }
  }

  const result = await safeExecute({
    organizationId: params.organizationId,
    subjectType: params.subjectType,
    subjectFingerprint: params.subjectFingerprint,
    executionEventId: params.operational.proof?.execution_event_id,
    plan,
    connectionId: params.connectionId,
    deviceId: params.deviceId,
  }, { supabase, circuitKey: `${params.organizationId}:${params.subjectType}` })

  if (result.routed) {
    await incrementProtocolMetric({ metricName: 'repairs_enqueued_7d' })
  }

  return {
    enqueued: result.routed,
    plane: repairPlane,
    idempotencyKey: result.idempotencyKey,
    manualLoginRequired: result.manualLoginRequired,
  }
}
