/**
 * Phase 44 — Autopilot cron. Enqueue from pending intents when guardian safe and scope allows.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { getSystemProtocolMode } from '@/lib/guardian/mode'
import { getMaxBehaviorModeForOrg } from '@/lib/network/behavior-modes'
import { evaluateExecutionContract } from '@/lib/kernel/trust-kernel'
import { buildOperationalState } from '@/lib/standard/state-primitive'
import { getAutopilotPolicyAndActivity, incrementAutopilotActivity } from '@/lib/autopilot/policy'
import { getScopesForConnection, getScopesForDevice, isPlaneAllowedByScopes, type ExecutionPlane } from '@/lib/execution/scopes'
import { computeExecutionPlan } from '@/lib/execution/plan/plan-engine'
import { safeExecute } from '@/lib/execution/safe-execute'
import { recordFeedEvent, FEED_SUMMARIES } from '@/lib/execution/feed-writer'
import { pickSkill } from '@/lib/skills/picker'
import { instantiatePlanFromSkill } from '@/lib/skills/instantiate'
import { recordSkillRun, updateSkillRunStatus, touchSkillLastUsed } from '@/lib/skills/runs'
import { getBestBindingForRouting } from '@/lib/bindings/registry'
import { checkExecutionStatus } from '@/lib/execution/kill-switch'
import { checkBudgetExceeded } from '@/lib/execution/budgets'
import { isFeatureEnabledForOrg } from '@/lib/feature-flags/engine'
import { isExecutionWithinSLO, shouldDisableAutopilotForSLO, recordExecutionOutcome } from '@/lib/execution/slo'
import { isActionAllowedInSafeMode } from '@/lib/execution/safe-mode'
import { subjectHash } from '@/lib/coordination/intent-hash'
import { computeOrgIdHash } from '@/lib/coordination/subject-hash'
import { broadcastPreflightIntent } from '@/lib/coordination/intent-broadcast-v2'
import { evaluatePreflightNegotiation } from '@/lib/coordination/intent-negotiator'
import { getActionFamily } from '@/lib/coordination/action-family'
import { resolveLocalRole } from '@/lib/coordination/role-resolver'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const

export const dynamic = 'force-dynamic'

const PLANES: ExecutionPlane[] = ['connectors', 'sidecar', 'runtime_node']

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = createServiceClient()

  const { data: policies } = await supabase
    .from('autopilot_policies')
    .select('org_id')
    .eq('enabled', true)

  if (!policies?.length) {
    return NextResponse.json({ ok: true, processed: 0, enqueued: 0 })
  }

  const { mode: guardianMode } = await getSystemProtocolMode()
  if (guardianMode === 'halted' || guardianMode === 'unsafe') {
    return NextResponse.json({ ok: true, skipped: 'guardian', processed: 0, enqueued: 0 })
  }

  let totalEnqueued = 0

  for (const row of policies as { org_id: string }[]) {
    const orgId = row.org_id
    
    // TRUST KERNEL: Check gates at org level (before processing intents)
    // Note: We check per-intent below, but this is a quick org-level filter
    const executionStatus = await checkExecutionStatus(supabase, orgId)
    if (!executionStatus.allowed) {
      continue // Skip this org
    }
    
    const budgetCheck = await checkBudgetExceeded(supabase, orgId, 'actions_per_hour')
    if (budgetCheck.exceeded) {
      await recordFeedEvent(supabase, {
        organizationId: orgId,
        sourceType: 'autopilot',
        humanSummary: 'Execution paused — rate limit reached.',
        status: 'blocked',
      }).catch(() => {})
      continue // Skip this org
    }
    
    const { enabled, planesAllowed, currentWindowCount, maxActionsPerHour } = await getAutopilotPolicyAndActivity(supabase, orgId)
    if (!enabled || currentWindowCount >= maxActionsPerHour) continue

    const { data: intents } = await supabase
      .from('operational_intents')
      .select('id, subject_type, subject_fingerprint, desired_state')
      .eq('organization_id', orgId)
      .eq('status', 'pending')
      .or('expires_at.is.null,expires_at.gt.' + new Date().toISOString())
      .order('created_at', { ascending: false })
      .limit(10)

    if (!intents?.length) continue

    const { data: connRow } = await supabase
      .from('org_connections')
      .select('id')
      .eq('organization_id', orgId)
      .eq('status', 'active')
      .limit(1)
      .maybeSingle()
    const connectionId = (connRow as { id: string } | null)?.id ?? null

    const { data: devRow } = await supabase
      .from('sidecar_device_registrations')
      .select('device_id')
      .eq('organization_id', orgId)
      .limit(1)
      .maybeSingle()
    const deviceId = (devRow as { device_id: string } | null)?.device_id ?? null

    let scopeAllowedPlanes: ExecutionPlane[] = []
    if (connectionId) {
      const bindings = await getScopesForConnection(supabase, connectionId)
      scopeAllowedPlanes = [...new Set([...scopeAllowedPlanes, ...PLANES.filter((p) => isPlaneAllowedByScopes(p, bindings))])]
    }
    if (deviceId) {
      const bindings = await getScopesForDevice(supabase, orgId, deviceId, false)
      scopeAllowedPlanes = [...new Set([...scopeAllowedPlanes, ...PLANES.filter((p) => isPlaneAllowedByScopes(p, bindings))])]
    }
    if (scopeAllowedPlanes.length === 0) continue

    const behaviorMode = await getMaxBehaviorModeForOrg(supabase, orgId)
    const modeAtLeastPassive = behaviorMode === 'passive' || behaviorMode === 'delegated'

    const scopeBindings = [
      ...(connectionId ? await getScopesForConnection(supabase, connectionId) : []),
      ...(deviceId ? await getScopesForDevice(supabase, orgId, deviceId, false) : []),
    ]

    for (const intent of intents as { id: string; subject_type: string; subject_fingerprint: string; desired_state: string }[]) {
      const { currentWindowCount: current } = await getAutopilotPolicyAndActivity(supabase, orgId)
      if (current >= maxActionsPerHour) break

      const operational = await buildOperationalState({
        organizationId: orgId,
        subjectType: intent.subject_type,
        subjectFingerprint: intent.subject_fingerprint,
      })
      if (!operational) continue

      // TRUST KERNEL: Single enforcement point - must be called BEFORE planning
      const kernelResult = await evaluateExecutionContract(supabase, {
        organizationId: orgId,
        operationalState: operational,
        guardianMode,
        budgetMetric: 'actions_per_hour',
        plane: connectionId ? 'connectors' : deviceId ? 'sidecar' : 'runtime_node',
      })

      if (!kernelResult.allowed) {
        await recordFeedEvent(supabase, {
          organizationId: orgId,
          sourceType: 'autopilot',
          humanSummary: FEED_SUMMARIES.autopilot_routed + ` (${kernelResult.decisionCode})`,
          status: 'skipped',
          executionEventId: intent.id,
          subjectType: intent.subject_type,
          subjectFingerprint: intent.subject_fingerprint,
        }).catch(() => {})
        continue
      }

      // DNEL: Get best binding for routing preference
      const binding = await getBestBindingForRouting(
        supabase,
        orgId,
        intent.subject_type,
        intent.subject_fingerprint,
        null // provider_hint could be derived from intent if available
      )

      // Prefer binding's plane if available and allowed
      let preferredConnectionId = connectionId
      let preferredDeviceId = deviceId
      if (binding) {
        if (binding.connectionId && scopeAllowedPlanes.includes('connectors')) {
          preferredConnectionId = binding.connectionId
        } else if (binding.deviceId && scopeAllowedPlanes.includes('sidecar')) {
          preferredDeviceId = binding.deviceId
        }
      }

      // ACL: Broadcast intent before planning
      try {
        const { broadcastIntent } = await import('@/lib/coordination/intent-broadcast')
        await broadcastIntent({
          organizationId: orgId,
          subjectType: intent.subject_type,
          subjectFingerprint: intent.subject_fingerprint,
          desiredState: intent.desired_state ?? 'completed',
          initiatingBehaviorMode: behaviorMode ?? 'verify',
          confidenceLevel: 0.8,
          coordinationPreference: 'align',
          expiresInMinutes: 30,
        }).catch(() => {})
      } catch {
        // Best-effort; don't fail autopilot
      }

      let plan = null as Awaited<ReturnType<typeof computeExecutionPlan>> | null
      let usedSkill: { skill: { id: string; name: string }; runId: string } | null = null

      const skillPick = await pickSkill(supabase, {
        orgId,
        subjectType: intent.subject_type,
        triggerState: 'intent_pending',
        desiredState: intent.desired_state ?? 'completed',
        behaviorMode: behaviorMode ?? 'verify',
        scopes: scopeBindings,
        availablePlanes: scopeAllowedPlanes,
      })

      if (skillPick) {
        const instantiated = instantiatePlanFromSkill({
          skill: skillPick.skill,
          subjectFingerprint: intent.subject_fingerprint,
          executionEventId: intent.id,
          connectionId: connectionId ?? undefined,
          deviceId: deviceId ?? undefined,
          nonDestructiveOnly: guardianMode === 'degraded',
        })
        if (
          instantiated.plane !== 'none' &&
          !instantiated.manualLoginRequired &&
          instantiated.steps.length > 0
        ) {
          const runId = await recordSkillRun(supabase, {
            organizationId: orgId,
            skillId: skillPick.skill.id,
            executionEventId: intent.id,
            intentId: intent.id,
            plane: instantiated.plane,
            status: 'planned',
          }).catch(() => '')
          const firstStepSkill = instantiated.steps[0]
          if (firstStepSkill) {
            const subjHashAor = subjectHash(intent.subject_type, intent.subject_fingerprint)
            const orgHashAor = computeOrgIdHash(orgId)
            const { data: coordRowAor } = await supabase.from('cross_org_subjects').select('coordination_level').eq('subject_hash', subjHashAor).maybeSingle()
            const coordLevelAor = (coordRowAor as { coordination_level?: string } | null)?.coordination_level ?? 'isolated'
            const roleRes = await resolveLocalRole(supabase, { subjectHash: subjHashAor, actionFamily: getActionFamily(firstStepSkill.actionKey), localOrgHash: orgHashAor, coordinationLevel: coordLevelAor as 'isolated' | 'observed' | 'aligned' | 'synchronized' }).catch(() => ({ recommendedBehavior: 'attempt_execution' as const }))
            if (roleRes.recommendedBehavior === 'wait_for_other' || roleRes.recommendedBehavior === 'observe_only') {
              continue
            }
            const subjHash = subjectHash(intent.subject_type, intent.subject_fingerprint)
            const orgHash = computeOrgIdHash(orgId)
            const { data: coordRow } = await supabase.from('cross_org_subjects').select('coordination_level').eq('subject_hash', subjHash).maybeSingle()
            const coordinationLevel = (coordRow as { coordination_level?: string } | null)?.coordination_level ?? 'isolated'
            const modeMap = { verify: 'observe' as const, assisted: 'assist' as const, passive: 'rely' as const, delegated: 'delegate' as const }
            const mode = modeMap[behaviorMode as keyof typeof modeMap] ?? 'observe'
            const intentType = (['update_state', 'repair_drift', 'publish_proof', 'close_ticket', 'comment', 'note', 'message', 'attach_reference'].includes(firstStepSkill.actionKey)) ? firstStepSkill.actionKey : 'update_state'
            const broadcastResult = await broadcastPreflightIntent(supabase, { orgId, subjectType: intent.subject_type, subjectFingerprint: intent.subject_fingerprint, intentType: intentType as 'update_state' | 'repair_drift' | 'publish_proof' | 'close_ticket' | 'comment' | 'note' | 'message' | 'attach_reference', actionKey: firstStepSkill.actionKey, desiredState: intent.desired_state ?? 'completed', planeHint: instantiated.plane, behaviorMode: mode, coordinationLevel: coordinationLevel as 'isolated' | 'observed' | 'aligned' | 'synchronized', confidence: 0.7 }).catch(() => ({ subject_hash: subjHash, canonical_intent_hash: '', expires_at: new Date().toISOString() }))
            const negotiation = broadcastResult.canonical_intent_hash ? await evaluatePreflightNegotiation(supabase, { subjectHash: broadcastResult.subject_hash, canonicalIntentHash: broadcastResult.canonical_intent_hash, localOrgHash: orgHash, localBehaviorMode: mode, coordinationLevel: coordinationLevel as 'isolated' | 'observed' | 'aligned' | 'synchronized', localConfidence: 0.7, intentType, actionKey: firstStepSkill.actionKey }).catch(() => ({ proceed: true, shouldDelay: false, waitMs: 0, reasonCode: 'no_other_intents', shouldDecompose: false })) : { proceed: true, shouldDelay: false, waitMs: 0, reasonCode: 'no_other_intents' as const, shouldDecompose: false }
            if (negotiation.shouldDelay) continue
          }
          const result = await safeExecute({
            organizationId: orgId,
            subjectType: intent.subject_type,
            subjectFingerprint: intent.subject_fingerprint,
            executionEventId: intent.id,
            plan: instantiated,
            connectionId: preferredConnectionId ?? undefined,
            deviceId: preferredDeviceId ?? undefined,
          }, { supabase, circuitKey: `autopilot:${orgId}` })
          if (result.routed && runId) {
            await updateSkillRunStatus(supabase, runId, 'enqueued').catch(() => {})
            await touchSkillLastUsed(supabase, skillPick.skill.id).catch(() => {})
            usedSkill = { skill: skillPick.skill, runId }
          } else if (runId) {
            await updateSkillRunStatus(
              supabase,
              runId,
              result.error?.includes('scope') ? 'blocked_by_scope' : 'failed',
              result.error ?? ''
            ).catch(() => {})
            await recordFeedEvent(supabase, {
              organizationId: orgId,
              sourceType: 'autopilot',
              executionEventId: intent.id,
              subjectType: intent.subject_type,
              subjectFingerprint: intent.subject_fingerprint,
              humanSummary: FEED_SUMMARIES.skill_fallback,
              status: 'info',
            }).catch(() => {})
          }
        }
      }

      if (!usedSkill) {
        const repairPlane =
          scopeAllowedPlanes.includes('connectors')
            ? 'cloud'
            : scopeAllowedPlanes.includes('sidecar')
              ? 'browser'
              : 'desktop'
        plan = await computeExecutionPlan({
          operational,
          guardianMode,
          organizationId: orgId,
          connectionId,
          deviceId,
          runtimeNodeAvailable: scopeAllowedPlanes.includes('runtime_node'),
          scopeAllowedPlanes,
          intentExistsForSubject: true,
          behaviorMode: behaviorMode ?? 'verify',
          diffResult: {
            status: 'drift',
            repairAllowed: true,
            recommendedRepairPlane: repairPlane,
            reason: 'autopilot_pending_intent',
          },
        })

        if (plan.plane !== 'none') {
          const firstStepPlan = plan.steps[0]
          if (firstStepPlan) {
            const subjHash = subjectHash(intent.subject_type, intent.subject_fingerprint)
            const orgHash = computeOrgIdHash(orgId)
            const roleResPlan = await resolveLocalRole(supabase, { subjectHash: subjHash, actionFamily: getActionFamily(firstStepPlan.actionKey), localOrgHash: orgHash, coordinationLevel: 'isolated' }).catch(() => ({ recommendedBehavior: 'attempt_execution' as const }))
            if (roleResPlan.recommendedBehavior === 'wait_for_other' || roleResPlan.recommendedBehavior === 'observe_only') {
              continue
            }
            const { data: coordRow } = await supabase.from('cross_org_subjects').select('coordination_level').eq('subject_hash', subjHash).maybeSingle()
            const coordinationLevel = (coordRow as { coordination_level?: string } | null)?.coordination_level ?? 'isolated'
            const modeMap = { verify: 'observe' as const, assisted: 'assist' as const, passive: 'rely' as const, delegated: 'delegate' as const }
            const mode = modeMap[behaviorMode as keyof typeof modeMap] ?? 'observe'
            const intentType = (['update_state', 'repair_drift', 'publish_proof', 'close_ticket', 'comment', 'note', 'message', 'attach_reference'].includes(firstStepPlan.actionKey)) ? firstStepPlan.actionKey : 'update_state'
            const broadcastResult = await broadcastPreflightIntent(supabase, { orgId, subjectType: intent.subject_type, subjectFingerprint: intent.subject_fingerprint, intentType: intentType as 'update_state' | 'repair_drift' | 'publish_proof' | 'close_ticket' | 'comment' | 'note' | 'message' | 'attach_reference', actionKey: firstStepPlan.actionKey, desiredState: intent.desired_state ?? 'completed', planeHint: plan.plane, behaviorMode: mode, coordinationLevel: coordinationLevel as 'isolated' | 'observed' | 'aligned' | 'synchronized', confidence: 0.7 }).catch(() => ({ subject_hash: subjHash, canonical_intent_hash: '', expires_at: new Date().toISOString() }))
            const negotiation = broadcastResult.canonical_intent_hash ? await evaluatePreflightNegotiation(supabase, { subjectHash: broadcastResult.subject_hash, canonicalIntentHash: broadcastResult.canonical_intent_hash, localOrgHash: orgHash, localBehaviorMode: mode, coordinationLevel: coordinationLevel as 'isolated' | 'observed' | 'aligned' | 'synchronized', localConfidence: 0.7, intentType, actionKey: firstStepPlan.actionKey }).catch(() => ({ proceed: true, shouldDelay: false, waitMs: 0, reasonCode: 'no_other_intents', shouldDecompose: false })) : { proceed: true, shouldDelay: false, waitMs: 0, reasonCode: 'no_other_intents' as const, shouldDecompose: false }
            if (negotiation.shouldDelay) continue
          }
          const result = await safeExecute({
            organizationId: orgId,
            subjectType: intent.subject_type,
            subjectFingerprint: intent.subject_fingerprint,
            executionEventId: intent.id,
            plan,
            connectionId: preferredConnectionId ?? undefined,
            deviceId: preferredDeviceId ?? undefined,
          }, { supabase, circuitKey: `autopilot:${orgId}` })

          if (result.routed) {
            const { allowed } = await incrementAutopilotActivity(supabase, orgId)
            if (allowed) {
              totalEnqueued++
              await recordFeedEvent(supabase, {
                organizationId: orgId,
                sourceType: 'autopilot',
                executionEventId: intent.id,
                subjectType: intent.subject_type,
                subjectFingerprint: intent.subject_fingerprint,
                humanSummary: FEED_SUMMARIES.autopilot_routed,
                status: 'info',
              }).catch(() => {})
            }
          }
        }
      } else {
        const { allowed } = await incrementAutopilotActivity(supabase, orgId)
        if (allowed) {
          totalEnqueued++
          await recordFeedEvent(supabase, {
            organizationId: orgId,
            sourceType: 'autopilot',
            executionEventId: intent.id,
            subjectType: intent.subject_type,
            subjectFingerprint: intent.subject_fingerprint,
            humanSummary: `Using learned skill: ${usedSkill.skill.name}`,
            status: 'info',
          }).catch(() => {})
        }
      }
    }
  }

  return NextResponse.json({ ok: true, processed: policies.length, enqueued: totalEnqueued })
}
