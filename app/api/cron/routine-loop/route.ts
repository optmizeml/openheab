/**
 * V13.4 — Routine loop. Evaluate active routines; execute or create one approval.
 * All execution via routeExecutionPlan only. No plan/steps in responses.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { getSystemProtocolMode } from '@/lib/guardian/mode'
import { checkExecutionStatus } from '@/lib/execution/kill-switch'
import { checkBudgetExceeded } from '@/lib/execution/budgets'
import { buildOperationalState } from '@/lib/standard/state-primitive'
import { computeExecutionPlan } from '@/lib/execution/plan/plan-engine'
import { safeExecute } from '@/lib/execution/safe-execute'
import { getScopesForConnection, getScopesForDevice, isPlaneAllowedByScopes } from '@/lib/execution/scopes'
import { createApprovalRequest } from '@/lib/operator/approvals'
import { computeSubjectHash } from '@/lib/coordination/subject-hash'
import { isStrictModeEnabled } from '@/lib/v11/health-guard'
import { isCircuitOpen } from '@/lib/v12_3/system-circuit-breaker'
import { recordGrowthEvent } from '@/lib/metrics/growth-metrics'
import { computeNextRunAt, type ScheduleNormalized } from '@/lib/v13_4/routine-compiler'
import { evaluateRoutine } from '@/lib/v13_4/routine-evaluators'
import type { ExecutionPlane } from '@/lib/execution/plan/plan-engine'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const
export const dynamic = 'force-dynamic'

const BACKOFF_MINUTES = 30

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const service = createServiceClient()
  const now = new Date()
  const nowIso = now.toISOString()

  const { data: routines } = await service
    .from('operator_routines')
    .select('id, organization_id, routine_type, subject_type, subject_fingerprint, subject_hash, schedule, approval_mode, last_run_at')
    .eq('active', true)
    .lte('next_run_at', nowIso)
    .order('next_run_at', { ascending: true })
    .limit(20)

  if (!routines?.length) {
    return NextResponse.json({ ok: true, processed: 0 })
  }

  const { mode: guardianMode } = await getSystemProtocolMode()
  if (guardianMode === 'halted' || guardianMode === 'unsafe') {
    return NextResponse.json({ ok: true, processed: 0, skipped: 'guardian' })
  }

  let processed = 0
  for (const routine of routines as Array<{
    id: string
    organization_id: string
    routine_type: string
    subject_type: string
    subject_fingerprint: string
    subject_hash: string
    schedule: string
    approval_mode: string
    last_run_at: string | null
  }>) {
    const orgId = routine.organization_id
    const execStatus = await checkExecutionStatus(service, orgId)
    if (!execStatus.allowed) {
      await recordRun(service, routine.id, orgId, 'blocked', 'execution_not_allowed', null, null)
      await updateRoutineOutcome(service, routine.id, 'blocked', nowIso, routine.schedule as ScheduleNormalized)
      await recordGrowthEvent(service, orgId, 'routine_run_blocked').catch(() => {})
      processed++
      continue
    }

    const budgetCheck = await checkBudgetExceeded(service, orgId, 'actions_per_hour')
    if (budgetCheck.exceeded) {
      await recordRun(service, routine.id, orgId, 'blocked', 'budget', null, null)
      await updateRoutineOutcome(service, routine.id, 'blocked', nowIso, routine.schedule as ScheduleNormalized)
      await recordGrowthEvent(service, orgId, 'routine_run_blocked').catch(() => {})
      processed++
      continue
    }

    const strictMode = await isStrictModeEnabled(service, orgId)
    const circuitOpen = isCircuitOpen('routine')

    let operational: Awaited<ReturnType<typeof buildOperationalState>> | null = null
    try {
      operational = await buildOperationalState({
        organizationId: orgId,
        subjectType: routine.subject_type,
        subjectFingerprint: routine.subject_fingerprint,
      })
    } catch {
      await recordRun(service, routine.id, orgId, 'failed', 'no_state', null, null)
      await updateRoutineOutcome(service, routine.id, 'failed', nowIso, routine.schedule as ScheduleNormalized, true)
      await recordGrowthEvent(service, orgId, 'routine_run_failed').catch(() => {})
      processed++
      continue
    }

    if (!operational) {
      await recordRun(service, routine.id, orgId, 'failed', 'no_state', null, null)
      await updateRoutineOutcome(service, routine.id, 'failed', nowIso, routine.schedule as ScheduleNormalized, true)
      processed++
      continue
    }

    const state = operational as unknown as Record<string, unknown>
    const evalResult = evaluateRoutine(routine.routine_type, state)

    if (!evalResult.action_needed) {
      await recordRun(service, routine.id, orgId, 'no_action', evalResult.reason_code, null, null)
      await updateRoutineOutcome(service, routine.id, 'no_action', nowIso, routine.schedule as ScheduleNormalized)
      await recordGrowthEvent(service, orgId, 'routine_run_no_action').catch(() => {})
      processed++
      continue
    }

    const needsApproval =
      routine.approval_mode === 'always_confirm' ||
      strictMode ||
      circuitOpen

    if (needsApproval) {
      const { id: approvalId } = await createApprovalRequest(service, {
        organization_id: orgId,
        subject_type: routine.subject_type,
        subject_fingerprint: routine.subject_fingerprint,
        subject_hash: routine.subject_hash,
        approval_type: 'routine_action_required',
        requested_action_family: evalResult.action_family,
        reason_code: evalResult.reason_code,
        reason_statement: evalResult.summary,
        explanation: {
          what: evalResult.summary,
          why: 'I can do this now, but approval is required.',
          next: 'Fix it or Not now.',
          responsibility: 'User',
        },
      }).catch(() => ({ id: '' }))
      await recordRun(service, routine.id, orgId, 'created_approval', evalResult.reason_code, approvalId || null, null)
      await updateRoutineOutcome(service, routine.id, 'created_approval', nowIso, routine.schedule as ScheduleNormalized)
      await recordGrowthEvent(service, orgId, 'routine_run_created_approval').catch(() => {})
      processed++
      continue
    }

    const { data: connRow } = await service
      .from('org_connections')
      .select('id')
      .eq('organization_id', orgId)
      .eq('status', 'active')
      .limit(1)
      .maybeSingle()
    const connectionId = (connRow as { id: string } | null)?.id ?? null
    const { data: deviceRow } = await service
      .from('sidecar_device_registrations')
      .select('device_id')
      .eq('organization_id', orgId)
      .is('revoked_at', null)
      .limit(1)
      .maybeSingle()
    const deviceId = (deviceRow as { device_id?: string } | null)?.device_id ?? null
    const scopeBindings = [
      ...(connectionId ? await getScopesForConnection(service, connectionId) : []),
      ...(deviceId ? await getScopesForDevice(service, orgId, deviceId, false) : []),
    ]
    const scopeAllowedPlanes: ExecutionPlane[] = (['connectors', 'sidecar', 'runtime_node'] as const).filter((p) =>
      isPlaneAllowedByScopes(p, scopeBindings)
    )

    try {
      const plan = await computeExecutionPlan({
        operational,
        guardianMode,
        organizationId: orgId,
        connectionId,
        deviceId,
        runtimeNodeAvailable: false,
        behaviorMode: 'assisted',
        intentExistsForSubject: true,
        scopeAllowedPlanes,
      })

      if (plan.plane === 'none' || !plan.steps.length) {
        await recordRun(service, routine.id, orgId, 'no_action', 'plan_empty', null, null)
        await updateRoutineOutcome(service, routine.id, 'no_action', nowIso, routine.schedule as ScheduleNormalized)
        await recordGrowthEvent(service, orgId, 'routine_run_no_action').catch(() => {})
        processed++
        continue
      }

      const oneStepPlan = { ...plan, steps: plan.steps.slice(0, 1) }
      const routeResult = await safeExecute({
        organizationId: orgId,
        subjectType: routine.subject_type,
        subjectFingerprint: routine.subject_fingerprint,
        plan: oneStepPlan,
        connectionId,
        deviceId,
      }, { supabase: service, circuitKey: `routine:${orgId}` })

      const decision = routeResult.routed ? 'executed' : 'failed'
      await recordRun(service, routine.id, orgId, decision, evalResult.reason_code, null, null)
      await updateRoutineOutcome(service, routine.id, decision, nowIso, routine.schedule as ScheduleNormalized, !routeResult.routed)
      await recordGrowthEvent(service, orgId, routeResult.routed ? 'routine_run_executed' : 'routine_run_failed').catch(() => {})
    } catch {
      await recordRun(service, routine.id, orgId, 'failed', 'execution_error', null, null)
      await updateRoutineOutcome(service, routine.id, 'failed', nowIso, routine.schedule as ScheduleNormalized, true)
      await recordGrowthEvent(service, orgId, 'routine_run_failed').catch(() => {})
    }
    processed++
  }

  return NextResponse.json({ ok: true, processed })
}

async function recordRun(
  service: ReturnType<typeof createServiceClient>,
  routineId: string,
  organizationId: string,
  decision: 'no_action' | 'created_approval' | 'executed' | 'blocked' | 'failed',
  reasonCode: string,
  createdApprovalId: string | null,
  executionEventId: string | null
): Promise<void> {
  await service.from('routine_runs').insert({
    routine_id: routineId,
    organization_id: organizationId,
    ran_at: new Date().toISOString(),
    decision,
    reason_code: reasonCode,
    created_approval_id: createdApprovalId,
    execution_event_id: executionEventId,
  })
}

async function updateRoutineOutcome(
  service: ReturnType<typeof createServiceClient>,
  routineId: string,
  outcome: 'no_action' | 'created_approval' | 'executed' | 'blocked' | 'failed',
  nowIso: string,
  schedule: ScheduleNormalized,
  backoff = false
): Promise<void> {
  const fromDate = new Date()
  if (backoff) fromDate.setTime(fromDate.getTime() + BACKOFF_MINUTES * 60 * 1000)
  const nextRun = computeNextRunAt(schedule, fromDate)
  await service
    .from('operator_routines')
    .update({
      last_run_at: nowIso,
      next_run_at: nextRun.toISOString(),
      last_outcome: outcome,
      updated_at: nowIso,
    })
    .eq('id', routineId)
}
