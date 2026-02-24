/**
 * SIDECAR — Report (internal, device token auth)
 * Sidecar posts observation/action result with proof hashes.
 * Backend: derived_states / divergence_records; may enqueue repair.
 */

import { NextRequest, NextResponse } from 'next/server'
import { verifyDeviceToken } from '@/lib/sidecar/device-token'
import { buildOperationalState } from '@/lib/standard/state-primitive'
import { diffObservedVsOperational } from '@/lib/reality/diff-engine'
import { enqueueRepair } from '@/lib/reality/repair-orchestrator'
import { createClient } from '@/lib/supabase/server'
import { incrementProtocolMetric } from '@/lib/invariants/metrics'
import { buildResultEnvelope, sanitizeExecutionDetail } from '@/lib/execution/result-schema'
import { startRun, recordStep, finishRun } from '@/lib/execution/run-trail'
import { recordFeedEvent, FEED_SUMMARIES } from '@/lib/execution/feed-writer'
import { runSidecarObserver } from '@/lib/attention/observers'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const

export const dynamic = 'force-dynamic'

function getBearerToken(request: NextRequest): string | null {
  const auth = request.headers.get('authorization')
  if (!auth?.startsWith('Bearer ')) return null
  return auth.slice(7).trim()
}

export async function POST(request: NextRequest) {
  try {
    const token = getBearerToken(request)
    if (!token) {
      return NextResponse.json({ error: 'Missing or invalid Authorization' }, { status: 401 })
    }

    let payload = verifyDeviceToken(token)
    if (!payload) {
      return NextResponse.json({ error: 'Invalid or expired device token' }, { status: 401 })
    }
    const supabase = await createClient()
    const { data: device } = await supabase
      .from('sidecar_device_registrations')
      .select('last_token_issued_at, revoked_at')
      .eq('organization_id', payload.orgId)
      .eq('device_id', payload.deviceId)
      .maybeSingle()
    const dev = device as { last_token_issued_at?: string; revoked_at?: string } | null
    if (dev?.revoked_at) {
      return NextResponse.json({ error: 'Device was revoked' }, { status: 401 })
    }
    const lastIssued = dev?.last_token_issued_at
    if (lastIssued) {
      payload = verifyDeviceToken(token, { lastTokenIssuedAt: lastIssued })
      if (!payload) {
        return NextResponse.json({ error: 'Device access was refreshed; use refresh endpoint' }, { status: 401 })
      }
    }

    const body = await request.json().catch(() => ({}))
    const isHeartbeat = Boolean(body.heartbeat)
    const subjectType = (body.subjectType ?? body.subject_type) as string
    const subjectFingerprint = (body.fingerprint ?? body.subject_fingerprint) as string
    const observedState = (body.state ?? body.observed_state) as string
    const proofHash = (body.proofHash ?? body.proof_hash) as string | undefined
    const executionEventId = (body.executionEventId ?? body.execution_event_id) as string | undefined
    const tabContextHash = (body.tab_context ?? body.tabContext) as string | undefined
    const manualLoginRequired = Boolean(body.manualLoginRequired ?? body.manual_login_required)
    const skippedByContract = Boolean(body.skippedByContract ?? body.skipped_by_contract)
    const sourceRuntime = body.source === 'runtime' || body.plane === 'runtime_node'
    const plane = sourceRuntime ? ('runtime_node' as const) : ('sidecar' as const)

    // Heartbeat: just update device last_seen_at and return early (no subject required)
    if (isHeartbeat) {
      await supabase.from('sidecar_device_registrations').upsert(
        {
          organization_id: payload.orgId,
          user_id: payload.userId,
          device_id: payload.deviceId,
          last_seen_at: new Date().toISOString(),
        },
        { onConflict: 'device_id' }
      )
      return NextResponse.json({ ok: true, heartbeat: true })
    }
    const outcome = skippedByContract
      ? ('skipped_by_contract' as const)
      : manualLoginRequired
        ? ('manual_login_required' as const)
        : ('succeeded' as const)
    const resultEnvelope = buildResultEnvelope({
      idempotencyKey: `report|${payload.orgId}|${payload.deviceId}|${subjectType}|${subjectFingerprint}`,
      plane,
      outcome,
      action_key: (body.action_key ?? body.actionKey) as string || 'report',
      execution_event_id: executionEventId ?? null,
      detail: typeof body.result === 'object' && body.result !== null
        ? sanitizeExecutionDetail(body.result as Record<string, unknown>)
        : { state: observedState },
    })

    if (!subjectType || !subjectFingerprint || observedState === undefined) {
      return NextResponse.json(
        { error: 'subjectType, fingerprint, and state required' },
        { status: 400 }
      )
    }

    await supabase.from('sidecar_device_registrations').upsert(
      {
        organization_id: payload.orgId,
        user_id: payload.userId,
        device_id: payload.deviceId,
        last_seen_at: new Date().toISOString(),
      },
      { onConflict: 'organization_id,device_id' }
    )

    const observedJson: Record<string, unknown> = {
      state: observedState,
      proofHash: proofHash ?? null,
      executionEventId: executionEventId ?? null,
      manualLoginRequired,
      skippedByContract: skippedByContract || undefined,
    }
    if (tabContextHash !== undefined) {
      observedJson.tab_context_hash = tabContextHash
    }

    await supabase.from('sidecar_observed_states').upsert(
      {
        organization_id: payload.orgId,
        device_id: payload.deviceId,
        subject_type: subjectType,
        subject_fingerprint: subjectFingerprint,
        observed_state_json: observedJson,
        result_json: resultEnvelope as unknown as Record<string, unknown>,
        proof_hash: proofHash ?? null,
        execution_event_id: executionEventId ?? null,
      },
      { onConflict: 'organization_id,device_id,subject_type,subject_fingerprint' }
    )

    const actionKey = (body.action_key ?? body.actionKey as string) || 'report'
    const idempotencyKey = `report|${payload.orgId}|${payload.deviceId}|${subjectType}|${subjectFingerprint}`
    try {
      const runId = await startRun(supabase, {
        orgId: payload.orgId,
        executionEventId: executionEventId ?? null,
        plane: sourceRuntime ? 'runtime_node' : 'sidecar',
        idempotencyKey,
      })
      await recordStep(supabase, {
        runId,
        stepIndex: 0,
        actionKey,
        provider: null,
        resultStatus: outcome === 'succeeded' ? 'succeeded' : outcome === 'skipped_by_contract' ? 'skipped' : 'failed',
        safeDetail: typeof body.result === 'object' && body.result !== null
          ? sanitizeExecutionDetail(body.result as Record<string, unknown>)
          : { state: observedState },
      })
      await finishRun(supabase, {
        runId,
        status: outcome === 'succeeded' ? 'succeeded' : outcome === 'skipped_by_contract' ? 'skipped' : 'failed',
      })
    } catch {
      /* ignore run trail */
    }

    await recordFeedEvent(supabase, {
      organizationId: payload.orgId,
      sourceType: sourceRuntime ? 'runtime' : 'sidecar',
      executionEventId: executionEventId ?? null,
      subjectType,
      subjectFingerprint,
      humanSummary: manualLoginRequired ? FEED_SUMMARIES.sidecar_manual_login : FEED_SUMMARIES.sidecar_step_done,
      status: manualLoginRequired ? 'info' : 'executed',
    }).catch(() => {})

    const resumeHint = body.resume_hint ?? body.resumeHint
    const safeResumeHint =
      resumeHint && typeof resumeHint === 'object'
        ? {
            url: typeof (resumeHint as any).url === 'string' ? (resumeHint as any).url.slice(0, 500) : undefined,
            instruction: typeof (resumeHint as any).instruction === 'string' ? (resumeHint as any).instruction.slice(0, 200) : undefined,
            lastStep: typeof (resumeHint as any).lastStep === 'string' ? (resumeHint as any).lastStep.slice(0, 100) : undefined,
          }
        : undefined

    if (manualLoginRequired) {
      await supabase
        .from('sidecar_plan_requests')
        .update({
          status: 'manual_login_required',
          resume_hint_json: safeResumeHint ?? undefined,
          updated_at: new Date().toISOString(),
        })
        .eq('organization_id', payload.orgId)
        .eq('device_id', payload.deviceId)
        .eq('subject_type', subjectType)
        .eq('subject_fingerprint', subjectFingerprint)
        .in('status', ['pending', 'running'])
    }
    if (skippedByContract) {
      await supabase
        .from('sidecar_plan_requests')
        .update({
          status: 'skipped_by_contract',
          updated_at: new Date().toISOString(),
        })
        .eq('organization_id', payload.orgId)
        .eq('device_id', payload.deviceId)
        .eq('subject_type', subjectType)
        .eq('subject_fingerprint', subjectFingerprint)
        .in('status', ['pending', 'running'])
    }

    if (skippedByContract) {
      return NextResponse.json({
        status: 'skipped',
        repairQueued: false,
        repairPlane: null,
      })
    }

    const operational = await buildOperationalState({
      organizationId: payload.orgId,
      subjectType,
      subjectFingerprint,
    })

    const diff = diffObservedVsOperational(
      {
        subjectType,
        subjectFingerprint,
        state: observedState,
        proofHash: proofHash ?? undefined,
        executionEventId,
      },
      operational
    )

    if (diff.status === 'drift' || diff.status === 'conflict') {
      const divKey = `div|${payload.orgId}|${subjectType}|${subjectFingerprint}`
      await supabase.from('divergence_records').upsert(
        {
          organization_id: payload.orgId,
          subject_type: subjectType,
          subject_fingerprint: subjectFingerprint,
          operational_state_snapshot: operational ?? {},
          observed_state_snapshot: observedJson,
          status: diff.status === 'conflict' ? 'conflict' : 'open',
          repair_plane: diff.recommendedRepairPlane ?? null,
          idempotency_key: divKey,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'idempotency_key' }
      )
    }

    await runSidecarObserver(supabase, {
      organizationId: payload.orgId,
      subjectType,
      subjectFingerprint,
      manualLoginRequired: manualLoginRequired || false,
      skippedByContract: skippedByContract || false,
      userCorrected: diff.status === 'conflict',
    }).catch(() => {})

    let repairResult: { enqueued: boolean; plane: string | null } = { enqueued: false, plane: null }
    if (diff.repairAllowed && diff.recommendedRepairPlane) {
      const result = await enqueueRepair({
        organizationId: payload.orgId,
        deviceId: payload.deviceId,
        subjectType,
        subjectFingerprint,
        diffResult: diff,
        payload: { observedState, proofHash, executionEventId },
      })
      repairResult = { enqueued: result.enqueued, plane: result.plane }
    }

    if (manualLoginRequired) {
      await incrementProtocolMetric({ metricName: 'execution_sidecar_manual_login_7d' })
    } else if (sourceRuntime) {
      await incrementProtocolMetric({ metricName: 'execution_runtime_ok_7d' })
    } else {
      await incrementProtocolMetric({ metricName: 'execution_sidecar_ok_7d' })
    }

    return NextResponse.json({
      status: diff.status,
      repairQueued: repairResult.enqueued,
      repairPlane: repairResult.plane,
    })
  } catch (e: unknown) {
    await incrementProtocolMetric({ metricName: 'execution_sidecar_fail_7d' }).catch(() => {})
    const message = e instanceof Error ? e.message : 'Internal error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
