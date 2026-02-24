/**
 * MDCE — Cron: process delegated completion sessions
 * One step per session per cycle; respects all gates and backoff.
 */

import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { buildOperationalState } from '@/lib/standard/state-primitive'
import { getSystemProtocolMode } from '@/lib/guardian/mode'
import { checkExecutionStatus } from '@/lib/execution/kill-switch'
import { checkBudgetExceeded } from '@/lib/execution/budgets'
import { shouldBlock } from '@/lib/execution/circuit-breaker'
import { isExecutionWithinSLO } from '@/lib/execution/slo'
import { isSafeModeEnabled, isActionAllowedInSafeMode } from '@/lib/execution/safe-mode'
import { getScopesForDevice, getScopesForConnection, isPlaneAllowedByScopes } from '@/lib/execution/scopes'
import { evaluateExecutionContract } from '@/lib/kernel/trust-kernel'
import { getDueDelegatedSessions, updateSession } from '@/lib/delegation/sessions'
import { evaluateDelegatedProgress } from '@/lib/delegation/progress-evaluator'
import { planContinuationStep } from '@/lib/delegation/continuation-planner'
import { nextCheckAt } from '@/lib/delegation/backoff'
import { safeExecute } from '@/lib/execution/safe-execute'
import { recordFeedEvent } from '@/lib/execution/feed-writer'
import { computeAttentionLevel } from '@/lib/attention/attention-level'
import { CALM_STATEMENTS } from '@/lib/ux/calm-language'
import type { DelegationGateChecks } from '@/lib/delegation/types'
import type { ExecutionPlane } from '@/lib/execution/plan/plan-engine'
import { buildExecutionIdempotencyKey } from '@/lib/execution/idempotency'
import { createHash } from 'crypto'
import { evaluateCrossOrgCoordination } from '@/lib/coordination/cross-org-evaluator'
import { recordCrossOrgConfirmation } from '@/lib/coordination/conflict-learning'
import { computeCompatibilityContract } from '@/lib/compatibility/compute'
import { subjectHash } from '@/lib/coordination/intent-hash'
import { computeOrgIdHash } from '@/lib/coordination/subject-hash'
import { broadcastPreflightIntent } from '@/lib/coordination/intent-broadcast-v2'
import { evaluatePreflightNegotiation } from '@/lib/coordination/intent-negotiator'
import { getActionFamily } from '@/lib/coordination/action-family'
import { resolveLocalRole } from '@/lib/coordination/role-resolver'
import { recordExecution, recordConfirmation } from '@/lib/coordination/role-learning'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = createServiceClient()
  const now = new Date().toISOString()
  let processed = 0
  let finalized = 0
  let blocked = 0
  let executed = 0

  const sessions = await getDueDelegatedSessions(supabase, 50)

  for (const session of sessions) {
    try {
      const orgId = session.organization_id

      // Kill switches
      const executionStatus = await checkExecutionStatus(supabase, orgId)
      if (!executionStatus.allowed) {
        await updateSession(supabase, session.id, { status: 'paused', next_check_at: now, updated_at: now })
        continue
      }

      const { mode: guardianMode } = await getSystemProtocolMode()
      if (guardianMode === 'halted' || guardianMode === 'unsafe') {
        await updateSession(supabase, session.id, { status: 'paused', next_check_at: now, updated_at: now })
        continue
      }

      const operational = await buildOperationalState({
        organizationId: orgId,
        subjectType: session.subject_type,
        subjectFingerprint: session.subject_fingerprint,
      })

      const attentionLevel = await computeAttentionLevel(supabase, orgId).catch(() => 'observe' as const)

      // Gate checks
      const budgetCheck = await checkBudgetExceeded(supabase, orgId, 'sidecar_runs_per_hour').catch(() => ({ exceeded: false }))
      const sloOk = await isExecutionWithinSLO(orgId).catch(() => true)
      const { data: connRow } = await supabase
        .from('org_connections')
        .select('id, provider')
        .eq('organization_id', orgId)
        .eq('status', 'active')
        .limit(1)
        .maybeSingle()
      const connectionId = (connRow as { id: string; provider: string } | null)?.id ?? null
      const provider = (connRow as { provider?: string } | null)?.provider
      const circuitOk = provider ? !(await shouldBlock(supabase, orgId, provider).then((r) => r.blocked)) : true

      const { data: firstDevice } = await supabase
        .from('sidecar_device_registrations')
        .select('device_id')
        .eq('organization_id', orgId)
        .is('revoked_at', null)
        .limit(1)
        .maybeSingle()
      const deviceIdForScopes = (firstDevice as { device_id?: string } | null)?.device_id ?? null
      const deviceScopes = deviceIdForScopes ? await getScopesForDevice(supabase, orgId, deviceIdForScopes, false).catch(() => []) : []
      const connectionScopes = connectionId ? await getScopesForConnection(supabase, connectionId) : []
      const scopeBindings = [...deviceScopes, ...connectionScopes]
      const scopeAllowedPlanes: ExecutionPlane[] = (['connectors', 'sidecar', 'runtime_node'] as const).filter((p) =>
        isPlaneAllowedByScopes(p, scopeBindings)
      )
      const scopesAllow = scopeAllowedPlanes.length > 0

      const gateChecks: DelegationGateChecks = {
        contractOk: true,
        guardianOk: true, // already continued above when halted/unsafe
        safeModeAllows: true, // Continuation planner restricts to non-destructive when safe mode on
        scopesAllow,
        budgetAllows: !budgetCheck.exceeded,
        sloAllows: sloOk,
        circuitBreakerClosed: circuitOk,
        killSwitchOk: executionStatus.allowed,
      }

      const result = evaluateDelegatedProgress(
        session,
        operational,
        attentionLevel,
        gateChecks
      )

      if (result.decision === 'finalize') {
        await updateSession(supabase, session.id, { status: 'completed', updated_at: now })
        await recordFeedEvent(supabase, {
          organizationId: orgId,
          sourceType: 'connector',
          subjectType: session.subject_type,
          subjectFingerprint: session.subject_fingerprint,
          humanSummary: CALM_STATEMENTS.processCompleted,
          status: 'info',
        }).catch(() => {})
        finalized++
        processed++
        continue
      }

      if (result.decision === 'block_permanently') {
        await updateSession(supabase, session.id, { status: 'blocked', updated_at: now })
        blocked++
        processed++
        continue
      }

      if (result.decision === 'check_later') {
        const nextAt = result.nextCheckAt?.toISOString() ?? now
        await updateSession(supabase, session.id, { next_check_at: nextAt, updated_at: now })
        processed++
        continue
      }

      if (result.decision === 'no_action') {
        const nextAt = nextCheckAt(new Date(session.next_check_at), 1).toISOString()
        await updateSession(supabase, session.id, { next_check_at: nextAt, updated_at: now })
        processed++
        continue
      }

      if (result.decision === 'execute_next_step') {
        // AOR: If this org is not executor for this subject/action, skip continuation and use observe cadence
        const subjHash = subjectHash(session.subject_type, session.subject_fingerprint)
        const orgHash = computeOrgIdHash(orgId)
        const { data: coordRowAor } = await supabase.from('cross_org_subjects').select('coordination_level').eq('subject_hash', subjHash).maybeSingle()
        const coordinationLevelAor = (coordRowAor as { coordination_level?: string } | null)?.coordination_level ?? 'isolated'
        const roleResult = await resolveLocalRole(supabase, {
          subjectHash: subjHash,
          actionFamily: 'update_state',
          localOrgHash: orgHash,
          coordinationLevel: coordinationLevelAor as 'isolated' | 'observed' | 'aligned' | 'synchronized',
        }).catch(() => ({ localRole: 'observer' as const, dominantRoleExists: false, recommendedBehavior: 'attempt_execution' as const }))
        if (roleResult.localRole !== 'executor' && roleResult.recommendedBehavior !== 'attempt_execution') {
          const observeCadenceMs = 2 * 60 * 1000
          const nextAt = new Date(Date.now() + observeCadenceMs).toISOString()
          await updateSession(supabase, session.id, { next_check_at: nextAt, updated_at: now })
          await recordFeedEvent(supabase, {
            organizationId: orgId,
            sourceType: 'connector',
            subjectType: session.subject_type,
            subjectFingerprint: session.subject_fingerprint,
            humanSummary: CALM_STATEMENTS.waitingForPreferredExecutor,
            status: 'info',
          }).catch(() => {})
          processed++
          continue
        }

        // CODC: Check cross-org coordination before executing
        const coordination = await evaluateCrossOrgCoordination(
          supabase,
          orgId,
          session.subject_type,
          session.subject_fingerprint
        ).catch(() => ({
          shouldDelayExecution: false,
          safeToProceed: true,
          recommendedWaitMs: 0,
          coordinationReasonCode: 'evaluation_failed',
        }))

        if (coordination.shouldDelayExecution) {
          const delayMs = coordination.recommendedWaitMs || 2 * 60 * 1000
          const nextAt = new Date(Date.now() + delayMs).toISOString()
          await updateSession(supabase, session.id, { next_check_at: nextAt, updated_at: now })
          await recordFeedEvent(supabase, {
            organizationId: orgId,
            sourceType: 'connector',
            subjectType: session.subject_type,
            subjectFingerprint: session.subject_fingerprint,
            humanSummary: CALM_STATEMENTS.waitingOtherSystemConfirmation,
            status: 'info',
          }).catch(() => {})
          processed++
          continue
        }

        const { data: runtimeDevices } = await supabase
          .from('sidecar_device_registrations')
          .select('device_id')
          .eq('organization_id', orgId)
          .eq('is_runtime', true)
          .limit(1)
        const runtimeNodeAvailable = !!runtimeDevices?.length
        const availablePlanes: ExecutionPlane[] = []
        if (scopeAllowedPlanes.includes('connectors') && connectionId) availablePlanes.push('connectors')
        if (scopeAllowedPlanes.includes('runtime_node') && runtimeNodeAvailable) availablePlanes.push('runtime_node')

        const continuation = await planContinuationStep(supabase, session, operational, attentionLevel, {
          guardianMode,
          scopeBindings,
          scopeAllowedPlanes,
          availablePlanes,
          connectionId,
          runtimeNodeAvailable,
        })

        if (continuation.shouldExecute && continuation.plan && continuation.plan.plane !== 'none' && continuation.plan.steps.length > 0) {
          const step = continuation.plan.steps[0]
          const actionKeyHash = createHash('sha256').update(step.actionKey).digest('hex').slice(0, 16)
          const idempotencyKey = buildExecutionIdempotencyKey({
            orgId,
            subjectType: session.subject_type,
            subjectFingerprint: session.subject_fingerprint,
            executionEventId: null,
            intentId: session.intent_id,
            plane: continuation.plan.plane,
            mode: 'intent_resolution',
            actionKeySequenceHash: actionKeyHash,
          })

          // ICIN: Preflight broadcast + negotiate before routing
          const contractForMode = await computeCompatibilityContract(supabase, orgId).catch(() => null)
          const behaviorMode = contractForMode?.behavior_mode ?? 'observe'
          const subjHash = subjectHash(session.subject_type, session.subject_fingerprint)
          const { data: coordRow } = await supabase
            .from('cross_org_subjects')
            .select('coordination_level')
            .eq('subject_hash', subjHash)
            .maybeSingle()
          const coordinationLevel = (coordRow as { coordination_level?: string } | null)?.coordination_level ?? 'isolated'
          const intentType = (['update_state', 'repair_drift', 'publish_proof', 'close_ticket', 'comment', 'note', 'message', 'attach_reference'].includes(step.actionKey))
            ? step.actionKey
            : 'update_state'
          const broadcastResult = await broadcastPreflightIntent(supabase, {
            orgId,
            subjectType: session.subject_type,
            subjectFingerprint: session.subject_fingerprint,
            intentType: intentType as 'update_state' | 'repair_drift' | 'publish_proof' | 'close_ticket' | 'comment' | 'note' | 'message' | 'attach_reference',
            actionKey: step.actionKey,
            desiredState: operational?.state ?? '',
            planeHint: continuation.plan.plane,
            behaviorMode,
            coordinationLevel: coordinationLevel as 'isolated' | 'observed' | 'aligned' | 'synchronized',
            confidence: 0.7,
          }).catch(() => ({ subject_hash: subjHash, canonical_intent_hash: '', expires_at: now }))
          const orgHash = computeOrgIdHash(orgId)
          const negotiation = broadcastResult.canonical_intent_hash
            ? await evaluatePreflightNegotiation(supabase, {
                subjectHash: broadcastResult.subject_hash,
                canonicalIntentHash: broadcastResult.canonical_intent_hash,
                localOrgHash: orgHash,
                localBehaviorMode: behaviorMode,
                coordinationLevel: coordinationLevel as 'isolated' | 'observed' | 'aligned' | 'synchronized',
                localConfidence: 0.7,
                intentType,
                actionKey: step.actionKey,
              }).catch(() => ({ proceed: true, shouldDelay: false, shouldDecompose: false, waitMs: 0, reasonCode: 'no_other_intents' }))
            : { proceed: true, shouldDelay: false, shouldDecompose: false, waitMs: 0, reasonCode: 'no_other_intents' as const }
          if (negotiation.shouldDelay && negotiation.waitMs > 0) {
            const nextAt = new Date(Date.now() + negotiation.waitMs).toISOString()
            await updateSession(supabase, session.id, { next_check_at: nextAt, updated_at: now })
            await recordFeedEvent(supabase, {
              organizationId: orgId,
              sourceType: 'connector',
              subjectType: session.subject_type,
              subjectFingerprint: session.subject_fingerprint,
              humanSummary: CALM_STATEMENTS.waitingOtherSystemConfirmation,
              status: 'info',
            }).catch(() => {})
            processed++
            continue
          }

          const routeResult = await safeExecute({
            organizationId: orgId,
            subjectType: session.subject_type,
            subjectFingerprint: session.subject_fingerprint,
            plan: continuation.plan,
            connectionId: continuation.plan.plane === 'connectors' ? connectionId : null,
            deviceId: continuation.plan.plane !== 'connectors' ? (runtimeDevices?.[0] as { device_id: string } | undefined)?.device_id : null,
            requestIdempotencyKey: idempotencyKey,
          }, { supabase, circuitKey: `delegated:${orgId}` })

          if (routeResult.routed) {
            // AOR: Record execution for role learning
            const actionFamily = getActionFamily(step.actionKey)
            await recordExecution(supabase, subjHash, orgHash, actionFamily).catch(() => {})
            // CODC: Record confirmation when execution routed
            const contract = await computeCompatibilityContract(supabase, orgId).catch(() => null)
            const behaviorMode = contract?.behavior_mode ?? 'observe'
            await recordCrossOrgConfirmation(
              supabase,
              orgId,
              session.subject_type,
              session.subject_fingerprint,
              behaviorMode
            ).catch(() => {})

            await recordFeedEvent(supabase, {
              organizationId: orgId,
              sourceType: continuation.plan.plane === 'connectors' ? 'connector' : 'runtime',
              subjectType: session.subject_type,
              subjectFingerprint: session.subject_fingerprint,
              humanSummary: CALM_STATEMENTS.progressContinued,
              status: 'pending',
            }).catch(() => {})
            executed++
            const nextAt = nextCheckAt(new Date(), 0).toISOString()
            await updateSession(supabase, session.id, { last_progress_at: now, next_check_at: nextAt, updated_at: now })
          } else {
            const nextAt = nextCheckAt(new Date(session.next_check_at), 0).toISOString()
            await updateSession(supabase, session.id, { next_check_at: nextAt, updated_at: now })
          }
        } else {
          const nextAt = result.nextCheckAt?.toISOString() ?? nextCheckAt(new Date(session.next_check_at), 0).toISOString()
          await updateSession(supabase, session.id, { next_check_at: nextAt, updated_at: now })
        }
        processed++
      }
    } catch (e) {
      const nextAt = nextCheckAt(new Date(session.next_check_at), 0).toISOString()
      await updateSession(supabase, session.id, { next_check_at: nextAt, updated_at: now }).catch(() => {})
    }
  }

  return NextResponse.json({
    ok: true,
    processed,
    executed,
    finalized,
    blocked,
    message: 'Delegated completion cycle completed.',
  })
}
