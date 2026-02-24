/**
 * SIDECAR — Execute (internal, device token auth)
 * Run skill / Run next / Run all safe steps. Picks skill or plan-engine, routes, returns compact response.
 */

import { createHash } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { verifyDeviceToken } from '@/lib/sidecar/device-token'
import { createClient } from '@/lib/supabase/server'
import { getSystemProtocolMode } from '@/lib/guardian/mode'
import { buildOperationalState } from '@/lib/standard/state-primitive'
import { getScopesForConnection, getScopesForDevice, isPlaneAllowedByScopes, isActionAllowedByScopes, getAllowedActionKeys } from '@/lib/execution/scopes'
import { computeExecutionPlan } from '@/lib/execution/plan/plan-engine'
import { safeExecute } from '@/lib/execution/safe-execute'
import { recordFeedEvent, FEED_SUMMARIES } from '@/lib/execution/feed-writer'
import { pickSkill } from '@/lib/skills/picker'
import { instantiatePlanFromSkill } from '@/lib/skills/instantiate'
import { recordSkillRun, updateSkillRunStatus, touchSkillLastUsed } from '@/lib/skills/runs'
import { incrementProtocolMetric } from '@/lib/invariants/metrics'
import { getMaxBehaviorModeForOrg } from '@/lib/network/behavior-modes'
import { checkExecutionStatus } from '@/lib/execution/kill-switch'
import { checkBudgetExceeded } from '@/lib/execution/budgets'
import { computePlanHash } from '@/lib/execution/plan-hash'
import { buildExecutionIdempotencyKey } from '@/lib/execution/idempotency'
import { claimIdempotencyKey } from '@/lib/execution/idempotency-claim'
import { checkExtensionVersion, checkRuntimeVersion, getMinimumVersions } from '@/lib/execution/version-check'
import { isExecutionWithinSLO } from '@/lib/execution/slo'
import { isActionAllowedInSafeMode } from '@/lib/execution/safe-mode'
import { evaluateExecutionContract } from '@/lib/kernel/trust-kernel'
import { CALM_STATEMENTS } from '@/lib/ux/calm-language'
import { explainExecutionWithCodes } from '@/lib/explanation'
import { computeAttentionLevel } from '@/lib/attention/attention-level'
import { proposePlans, validateProposedPlan, type ProposalContext } from '@/lib/agents/proposal'
import { shouldBlock } from '@/lib/execution/circuit-breaker'
import { diffObservedVsOperational } from '@/lib/reality/diff-engine'
import { ensureActiveSession } from '@/lib/delegation/sessions'
import type { ExecutionPlane } from '@/lib/execution/plan/plan-engine'
import { createServiceClient } from '@/lib/supabase/service'
import { subjectHash, INTENT_TYPE_ALLOWLIST } from '@/lib/coordination/intent-hash'
import { computeOrgIdHash, computeSubjectHash } from '@/lib/coordination/subject-hash'
import { signResumeToken, buildResumeUrl } from '@/lib/resume/resume-token'
import { broadcastPreflightIntent } from '@/lib/coordination/intent-broadcast-v2'
import { evaluatePreflightNegotiation } from '@/lib/coordination/intent-negotiator'
import { getActionFamily } from '@/lib/coordination/action-family'
import { resolveLocalRole } from '@/lib/coordination/role-resolver'
import { recordExecution } from '@/lib/coordination/role-learning'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const
export const dynamic = 'force-dynamic'

const IDEMPOTENCY_WINDOW_SEC = 60

function getBearerToken(request: NextRequest): string | null {
  const auth = request.headers.get('authorization')
  if (!auth?.startsWith('Bearer ')) return null
  return auth.slice(7).trim()
}

function roundedMinute(now: Date): string {
  const t = new Date(now)
  t.setSeconds(0, 0)
  return t.toISOString().slice(0, 16)
}

/**
 * Build idempotency key for sidecar execute using unified ERC format.
 * Includes tabContextHash in actionKeySequenceHash for tab-scoped deduplication.
 */
function buildSidecarIdempotencyKey(params: {
  orgId: string
  subjectType: string
  subjectFingerprint: string
  mode: 'skill' | 'next' | 'all_safe'
  tabContextHash: string
  executionEventId?: string | null
}): string {
  // Include tabContextHash in actionKeySequenceHash for tab-scoped deduplication
  const actionKeySequenceHash = params.tabContextHash
    ? createHash('sha256').update(`tab:${params.tabContextHash}:mode:${params.mode}`).digest('hex').slice(0, 16)
    : null

  return buildExecutionIdempotencyKey({
    orgId: params.orgId,
    subjectType: params.subjectType,
    subjectFingerprint: params.subjectFingerprint,
    executionEventId: params.executionEventId ?? null,
    intentId: null,
    plane: 'sidecar', // Will be adjusted per actual plane in router
    mode: params.mode,
    actionKeySequenceHash,
  })
}

export async function POST(request: NextRequest) {
  try {
    // Protocol version handshake
    const extVersion = request.headers.get('X-ExecutionOS-Ext-Version')
    const runtimeVersion = request.headers.get('X-ExecutionOS-Runtime-Version')
    const extProto = request.headers.get('X-ExecutionOS-Ext-Proto')
    const { extension: minExtVersion, runtime: minRuntimeVersion } = getMinimumVersions()
    
    // Check extension version compatibility
    if (extVersion && extProto === '1') {
      const extCheck = checkExtensionVersion(extVersion, minExtVersion)
      if (!extCheck.allowed) {
        const explanation = explainExecutionWithCodes({
          decisionCode: 'upgrade_required',
          reasonCode: 'extension_upgrade_required',
          operationalState: null,
          manualLoginRequired: false,
        })
        return NextResponse.json(
          {
            ok: true,
            decision: 'upgrade_required',
            plane: 'none',
            stepsPlanned: 0,
            stepsEnqueued: 0,
            manualLoginRequired: false,
            reasonCode: 'extension_upgrade_required',
            reason_statement: explanation.reason_statement,
            explanation,
            minExtensionVersion: extCheck.minExtensionVersion,
          },
          {
            status: 426, // Upgrade Required
            headers: { 'X-ExecutionOS-Min-Ext-Version': minExtVersion },
          }
        )
      }
    }
    
    // Check runtime version compatibility
    if (runtimeVersion) {
      const runtimeCheck = checkRuntimeVersion(runtimeVersion, minRuntimeVersion)
      if (!runtimeCheck.allowed) {
        const explanation = explainExecutionWithCodes({
          decisionCode: 'upgrade_required',
          reasonCode: 'runtime_upgrade_required',
          operationalState: null,
          manualLoginRequired: false,
        })
        return NextResponse.json(
          {
            ok: true,
            decision: 'upgrade_required',
            plane: 'none',
            stepsPlanned: 0,
            stepsEnqueued: 0,
            manualLoginRequired: false,
            reasonCode: 'runtime_upgrade_required',
            reason_statement: explanation.reason_statement,
            explanation,
            minRuntimeVersion: runtimeCheck.minRuntimeVersion,
          },
          {
            status: 426, // Upgrade Required
            headers: { 'X-ExecutionOS-Min-Runtime-Version': minRuntimeVersion },
          }
        )
      }
    }
    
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
      .select('last_token_issued_at, revoked_at, device_type')
      .eq('organization_id', payload.orgId)
      .eq('device_id', payload.deviceId)
      .maybeSingle()
    const dev = device as { last_token_issued_at?: string; revoked_at?: string; device_type?: string } | null
    const deviceType = dev?.device_type || 'chrome_extension'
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
    const orgId = (body.orgId ?? payload.orgId) as string
    const subjectType = (body.subject_type ?? body.subjectType) as string
    const subjectFingerprint = (body.subject_fingerprint ?? body.fingerprint) as string
    const tabContext = (body.tab_context ?? body.tabContext) as { tab_context_hash?: string; domain?: string; landmark_count?: number } | undefined
    const mode = (body.mode ?? 'skill') as 'skill' | 'next' | 'all_safe'
    const maxSteps = Math.min(30, Math.max(1, Number(body.maxSteps) ?? 3))
    const desiredState = (body.desired_state ?? body.desiredState) as string | undefined
    const counterpartyFingerprint = (body.counterparty_fingerprint ?? body.counterpartyFingerprint) as string | null | undefined

    if (!subjectType || !subjectFingerprint) {
      return NextResponse.json({ error: 'subject_type and subject_fingerprint required' }, { status: 400 })
    }
    if (!['skill', 'next', 'all_safe'].includes(mode)) {
      return NextResponse.json({ error: 'mode must be skill, next, or all_safe' }, { status: 400 })
    }

    const tabContextHash = tabContext?.tab_context_hash ?? ''

    // TRUST KERNEL: Single enforcement point - must be called BEFORE planning
    const operational = await buildOperationalState({
      organizationId: orgId,
      subjectType,
      subjectFingerprint,
    })
    
    const kernelResult = await evaluateExecutionContract(supabase, {
      organizationId: orgId,
      operationalState: operational,
      budgetMetric: 'sidecar_runs_per_hour',
      plane: 'sidecar',
    })

      if (!kernelResult.allowed) {
      // Map kernel decision codes to response format
      const decision: string = kernelResult.decisionCode
      const rawReasonCode = kernelResult.reasonCode || kernelResult.decisionCode
      const reasonCode =
        decision === 'skipped_by_contract' && operational?.assumed === true
          ? 'assumed_or_must_rely_or_irreversible'
          : rawReasonCode

      const explanation = explainExecutionWithCodes({
        decisionCode: decision,
        reasonCode,
        operationalState: operational,
        manualLoginRequired: false,
      })

      const response: any = {
        ok: true,
        decision,
        plane: 'none',
        stepsPlanned: 0,
        stepsEnqueued: 0,
        manualLoginRequired: false,
        reasonCode,
        reason_statement: explanation.reason_statement,
        explanation,
      }

      // Add budget info if budget exceeded
      if (kernelResult.decisionCode === 'blocked_budget') {
        const budgetCheck = await checkBudgetExceeded(supabase, orgId, 'sidecar_runs_per_hour')
        response.budgetInfo = {
          current: budgetCheck.current,
          limit: budgetCheck.limit,
          metric: 'sidecar_runs_per_hour',
        }
      }

      return NextResponse.json(response)
    }

    // Kernel passed - use guardian mode and nonDestructiveOnly from kernel
    const guardianMode = kernelResult.guardianMode
    const nonDestructiveOnly = kernelResult.nonDestructiveOnly

    if (!operational) {
      const explanation = explainExecutionWithCodes({
        decisionCode: 'no_plan',
        reasonCode: 'no_state',
        operationalState: null,
        manualLoginRequired: false,
      })
      return NextResponse.json({
        ok: true,
        decision: 'no_plan',
        plane: 'none',
        stepsPlanned: 0,
        stepsEnqueued: 0,
        manualLoginRequired: false,
        reasonCode: 'no_state',
        reason_statement: explanation.reason_statement,
        explanation,
      })
    }

    const expectedTabContextHash = (body.expected_tab_context_hash ?? body.expectedTabContextHash) as string | undefined
    if (expectedTabContextHash && tabContextHash && expectedTabContextHash !== tabContextHash) {
      const explanation = explainExecutionWithCodes({
        decisionCode: 'manual_login_required',
        reasonCode: 'tab_context_mismatch',
        operationalState: operational,
        manualLoginRequired: true,
      })
      return NextResponse.json({
        ok: true,
        decision: 'manual_login_required',
        plane: 'none',
        stepsPlanned: 0,
        stepsEnqueued: 0,
        manualLoginRequired: true,
        reasonCode: 'tab_context_mismatch',
        reason_statement: explanation.reason_statement,
        explanation,
      })
    }

    const { data: connRow } = await supabase
      .from('org_connections')
      .select('id')
      .eq('organization_id', orgId)
      .eq('status', 'active')
      .limit(1)
      .maybeSingle()
    const connectionId = (connRow as { id: string } | null)?.id ?? null

    const deviceScopes = await getScopesForDevice(supabase, orgId, payload.deviceId, false)
    const connectionScopes = connectionId ? await getScopesForConnection(supabase, connectionId) : []
    const scopeBindings = [...deviceScopes, ...connectionScopes]
    
    // Mobile web: prefer connectors plane, limit sidecar (no DOM automation)
    const PLANES: ExecutionPlane[] = deviceType === 'mobile_web'
      ? ['connectors', 'runtime_node'] // Exclude sidecar for mobile
      : ['connectors', 'sidecar', 'runtime_node']
    const scopeAllowedPlanes = PLANES.filter((p) => isPlaneAllowedByScopes(p as 'connectors' | 'sidecar' | 'runtime_node', scopeBindings))
    
    // Mobile web: if no connectors available, return manual_login_required + resume token
    if (deviceType === 'mobile_web' && !connectionId && scopeAllowedPlanes.length === 0) {
      const subject_hash = computeSubjectHash(subjectType, subjectFingerprint)
      const resume_token = signResumeToken({
        subject_hash,
        subject_type: subjectType,
        subject_fingerprint: subjectFingerprint,
        intended_action: mode,
      })
      const resume_url = buildResumeUrl(resume_token)
      const explanation = explainExecutionWithCodes({
        decisionCode: 'manual_login_required',
        reasonCode: 'no_sidecar_plane',
        operationalState: operational,
        manualLoginRequired: true,
      })
      return NextResponse.json({
        ok: true,
        decision: 'manual_login_required',
        plane: 'none',
        stepsPlanned: 0,
        stepsEnqueued: 0,
        manualLoginRequired: true,
        reasonCode: 'no_sidecar_plane',
        reason_statement: explanation.reason_statement,
        resume_token,
        resume_url,
        explanation,
      })
    }

    const connectionIds = connectionId ? [connectionId] : []
    const { data: runtimeDevices } = await supabase
      .from('sidecar_device_registrations')
      .select('device_id')
      .eq('organization_id', orgId)
      .eq('is_runtime', true)
      .limit(1)
    const runtimeNodeAvailable = !!runtimeDevices?.length
    const availablePlanes: ExecutionPlane[] = []
    if (scopeAllowedPlanes.includes('connectors') && connectionId) availablePlanes.push('connectors')
    if (scopeAllowedPlanes.includes('sidecar')) availablePlanes.push('sidecar')
    if (scopeAllowedPlanes.includes('runtime_node') && runtimeNodeAvailable) availablePlanes.push('runtime_node')

    // Build unified ERC idempotency key (will be adjusted per plane in router)
    // Note: We build a preliminary key here; the router will build the final key per plane
    const preliminaryKey = buildSidecarIdempotencyKey({
      orgId,
      subjectType,
      subjectFingerprint,
      mode,
      tabContextHash,
      executionEventId: null, // Will be set by router if available
    })

    // Note: Idempotency claiming happens in routeExecutionPlan after plan is computed
    // We keep the preliminary key for response correlation
    const reqKey = preliminaryKey

    const behaviorMode = await getMaxBehaviorModeForOrg(supabase, orgId)
    // nonDestructiveOnly already set from Trust Kernel

    // ACL: Check coordination signal before planning
    let coordinationWarning: string | null = null
    try {
      const { generateCoordinationSignal } = await import('@/lib/coordination/signal')
      const signal = await generateCoordinationSignal({
        subjectType,
        subjectFingerprint,
      })
      
      if (signal.signal === 'wait' || signal.signal === 'avoid') {
        coordinationWarning = signal.signal === 'wait'
          ? 'Another system may be updating this outcome. Consider waiting.'
          : 'Another system may be updating this outcome. Conflict risk detected.'
      }
    } catch {
      // Best-effort
    }

    let plan = null as Awaited<ReturnType<typeof computeExecutionPlan>> | null
    let usedSkill: { id: string; name: string; version: number; reason: string } | null = null
    const desiredStateResolved = desiredState ?? operational.state ?? 'completed'
    let plannerMetadata: {
      proposed: boolean
      accepted: boolean
      rejectionReasonCode?: string
      safeFallbackUsed: boolean
    } | undefined = undefined

    // TAPL: Try proposal engine if behaviorMode >= assisted and not skill mode
    if (mode !== 'skill' && (behaviorMode === 'assisted' || behaviorMode === 'passive' || behaviorMode === 'delegated')) {
      try {
        // Get attention level
        const attentionLevel = await computeAttentionLevel(supabase, orgId).catch(() => 'observe' as const)
        
        // Get budgets summary
        const budgetCheck = await checkBudgetExceeded(supabase, orgId, 'sidecar_runs_per_hour').catch(() => ({ exceeded: false, current: 0, limit: 50 }))
        const budgetsSummary = budgetCheck.exceeded
          ? null
          : {
              current: budgetCheck.current,
              limit: budgetCheck.limit,
              metric: 'sidecar_runs_per_hour',
              percentUsed: budgetCheck.limit > 0 ? budgetCheck.current / budgetCheck.limit : 0,
            }

        // Get provider health (circuit breaker status)
        const providerHealth: ProposalContext['providerHealth'] = []
        if (connectionId) {
          const { data: connections } = await supabase
            .from('org_connections')
            .select('provider')
            .eq('id', connectionId)
            .maybeSingle()
          if (connections?.provider) {
            const circuitStatus = await shouldBlock(supabase, orgId, connections.provider).catch(() => ({ blocked: false }))
            providerHealth.push({
              provider: connections.provider,
              circuitBreakerOpen: circuitStatus.blocked,
              needsReauth: false, // Would check connection status
            })
          }
        }

        // Get diff result if operational state exists
        const diffResult = operational
          ? diffObservedVsOperational(
              {
                subjectType,
                subjectFingerprint,
                state: operational.state,
              },
              operational
            )
          : null

        // Get intent if exists
        const { data: intent } = await supabase
          .from('operational_intents')
          .select('id, desired_state')
          .eq('organization_id', orgId)
          .eq('subject_type', subjectType)
          .eq('subject_fingerprint', subjectFingerprint)
          .eq('status', 'pending')
          .limit(1)
          .maybeSingle()

        // Build proposal context
        const proposalCtx: ProposalContext = {
          orgId,
          subjectType,
          subjectFingerprint,
          behaviorMode: behaviorMode ?? 'verify',
          attentionLevel,
          operationalState: operational,
          intent: intent
            ? {
                intentId: intent.id,
                desiredState: (intent as any).desired_state || desiredStateResolved,
              }
            : null,
          diffResult,
          bindings: undefined, // Could extract from subject if needed
          availablePlanes,
          scopeAllowedPlanes,
          scopeBindings,
          guardianMode,
          budgetsSummary,
          providerHealth: providerHealth.length > 0 ? providerHealth : undefined,
          tabContextHash,
          expectedTabContextHash,
          connectionId: connectionId ?? undefined,
          runtimeNodeAvailable,
        }

        // Propose plans
        const proposals = await proposePlans(proposalCtx, supabase)
        if (proposals.length > 0) {
          // Pick best proposal (highest confidence, prefer skills)
          const bestProposal = proposals.reduce((best, current) => {
            if (current.skillId && !best.skillId) return current
            if (!current.skillId && best.skillId) return best
            return current.confidence > best.confidence ? current : best
          })

          // Get allowed action keys for validation
          const allowedActionKeys = getAllowedActionKeys(scopeBindings)

          // Validate proposal
          const validation = await validateProposedPlan(bestProposal, proposalCtx, allowedActionKeys)

          if (validation.ok) {
            // Proposal accepted - use it as plan
            plan = {
              plane: bestProposal.plane,
              steps: bestProposal.steps,
              manualLoginRequired: false,
              plannerMetadata: {
                plannerName: bestProposal.skillId ? 'skill' : 'proposal_engine',
                plannerVersion: '1.0',
                plannerConfidence: bestProposal.confidence,
                planSource: bestProposal.skillId ? 'skill' : 'plan_engine',
              },
            }
            plannerMetadata = {
              proposed: true,
              accepted: true,
              safeFallbackUsed: false,
            }
            if (bestProposal.skillId) {
              usedSkill = {
                id: bestProposal.skillId,
                name: bestProposal.skillName || 'Unknown',
                version: 1,
                reason: 'matched_skill',
              }
            }
            // Apply mode slicing
            if (mode === 'next') {
              plan = { ...plan, steps: plan.steps.slice(0, 1) }
            } else if (mode === 'all_safe') {
              plan = { ...plan, steps: plan.steps.slice(0, maxSteps) }
            }
            // Increment proposal accepted metric
            await incrementProtocolMetric({ metricName: 'proposal_accepted_7d', organizationId: orgId }).catch(() => {})
          } else {
            // Proposal rejected - fallback to safe plan or computeExecutionPlan
            plannerMetadata = {
              proposed: true,
              accepted: false,
              rejectionReasonCode: validation.rejectionReasonCode,
              safeFallbackUsed: true,
            }
            // Use safe fallback proposal (always present) or fall through to computeExecutionPlan
            const safeFallback = proposals.find((p) => p.rationaleCodes.includes('safe_fallback'))
            if (safeFallback && safeFallback.plane !== 'none') {
              plan = {
                plane: safeFallback.plane,
                steps: safeFallback.steps,
                manualLoginRequired: false,
                plannerMetadata: {
                  plannerName: 'proposal_engine',
                  plannerVersion: '1.0',
                  plannerConfidence: safeFallback.confidence,
                  planSource: 'plan_engine',
                  rejectionReason: validation.rejectionReasonStatement,
                },
              }
              // Apply mode slicing
              if (mode === 'next') {
                plan = { ...plan, steps: plan.steps.slice(0, 1) }
              } else if (mode === 'all_safe') {
                plan = { ...plan, steps: plan.steps.slice(0, maxSteps) }
              }
            }
            // If safe fallback is 'none', fall through to computeExecutionPlan below
            // Record feed event
            await recordFeedEvent(supabase, {
              organizationId: orgId,
              sourceType: 'sidecar',
              humanSummary: CALM_STATEMENTS.proposedPlanRejected,
              status: 'info',
            }).catch(() => {})
            // Increment rejection metrics
            await incrementProtocolMetric({ metricName: 'proposal_rejected_7d', organizationId: orgId }).catch(() => {})
            if (validation.rejectionReasonCode) {
              // Dynamic metric name - use string concatenation (metrics are best-effort)
              const dynamicMetricName = `proposal_rejected_by_reason_${validation.rejectionReasonCode}_7d` as any
              await incrementProtocolMetric({
                metricName: dynamicMetricName,
                organizationId: orgId,
              }).catch(() => {})
            }
            if (plan) {
              await incrementProtocolMetric({ metricName: 'safe_fallback_used_7d', organizationId: orgId }).catch(() => {})
            }
          }
          // Increment proposals generated metric
          await incrementProtocolMetric({ metricName: 'proposal_plans_generated_7d', organizationId: orgId }).catch(() => {})
        }
      } catch (error) {
        // TAPL proposal failed - fallback to existing plan computation
        console.warn('[TAPL] Proposal failed, using fallback:', error)
      }
    }

    if (mode === 'skill') {
      const skillPick = await pickSkill(supabase, {
        orgId,
        subjectType,
        triggerState: 'intent_pending',
        desiredState: desiredStateResolved,
        behaviorMode: behaviorMode ?? 'verify',
        scopes: scopeBindings,
        availablePlanes,
      })
      if (skillPick) {
        const instantiated = instantiatePlanFromSkill({
          skill: skillPick.skill,
          subjectFingerprint,
          connectionId: connectionId ?? undefined,
          deviceId: payload.deviceId,
          nonDestructiveOnly,
        })
        if (instantiated.manualLoginRequired) {
          return NextResponse.json({
            ok: true,
            decision: 'manual_login_required',
            plane: instantiated.plane,
            stepsPlanned: instantiated.steps.length,
            stepsEnqueued: 0,
            manualLoginRequired: true,
            reasonCode: instantiated.reason ?? 'skill_missing_bindings',
          })
        }
        if (instantiated.plane !== 'none' && instantiated.steps.length > 0) {
          plan = instantiated
          usedSkill = {
            id: skillPick.skill.id,
            name: skillPick.skill.name,
            version: skillPick.skill.version,
            reason: skillPick.reason,
          }
        }
      }
    }

    if (!plan) {
      // Mobile web: prefer connectors plane
      const repairPlane = deviceType === 'mobile_web'
        ? (scopeAllowedPlanes.includes('connectors') ? 'cloud' : 'desktop')
        : (scopeAllowedPlanes.includes('connectors') ? 'cloud'
          : scopeAllowedPlanes.includes('sidecar') ? 'browser'
          : 'desktop')
      plan = await computeExecutionPlan({
        operational,
        guardianMode,
        organizationId: orgId,
        connectionId,
        deviceId: payload.deviceId,
        runtimeNodeAvailable,
        scopeAllowedPlanes,
        intentExistsForSubject: true,
        behaviorMode: behaviorMode ?? 'verify',
        diffResult: {
          status: 'drift',
          repairAllowed: true,
          recommendedRepairPlane: repairPlane,
          reason: 'sidecar_execute',
        },
      })

      if (mode === 'next') {
        plan = { ...plan, steps: plan.steps.slice(0, 1) }
      } else if (mode === 'all_safe') {
        plan = { ...plan, steps: plan.steps.slice(0, maxSteps) }
      }
    } else {
      if (mode === 'next') {
        plan = { ...plan, steps: plan.steps.slice(0, 1) }
      } else if (mode === 'all_safe') {
        plan = { ...plan, steps: plan.steps.slice(0, maxSteps) }
      }
    }

    // Record feed event for rejected proposals (if not already recorded by TAPL)
    if (plan?.plannerMetadata?.rejectionReason && !plannerMetadata) {
      await recordFeedEvent(supabase, {
        organizationId: orgId,
        sourceType: 'sidecar',
        humanSummary: CALM_STATEMENTS.proposedPlanRejected,
        status: 'info',
      }).catch(() => {})
    }

    if (plan.plane === 'none') {
      if (plan.reason === 'missing_scope_binding') {
        await incrementProtocolMetric({ metricName: 'execution_blocked_missing_scope_7d', organizationId: orgId }).catch(() => {})
        const explanation = explainExecutionWithCodes({
          decisionCode: 'blocked_by_scope',
          reasonCode: 'missing_scope_binding',
          operationalState: operational,
          manualLoginRequired: false,
        })
        return NextResponse.json({
          ok: true,
          decision: 'blocked_by_scope',
          plane: 'none',
          stepsPlanned: plan.steps.length,
          stepsEnqueued: 0,
          manualLoginRequired: false,
          reasonCode: 'missing_scope_binding',
          reason_statement: explanation.reason_statement,
          explanation,
        })
      }
      const explanation = explainExecutionWithCodes({
        decisionCode: 'no_plan',
        reasonCode: plan.reason ?? 'no_plan',
        operationalState: operational,
        manualLoginRequired: plan.manualLoginRequired,
      })
      return NextResponse.json({
        ok: true,
        decision: 'no_plan',
        plane: 'none',
        stepsPlanned: plan.steps.length,
        stepsEnqueued: 0,
        manualLoginRequired: plan.manualLoginRequired,
        reasonCode: plan.reason ?? 'no_plan',
        reason_statement: explanation.reason_statement,
        explanation,
      })
    }

    const firstStep = plan.steps[0]
    if (firstStep && scopeAllowedPlanes.length > 0) {
      const planeAllowed = scopeAllowedPlanes.includes(plan.plane)
      const actionAllowed = isActionAllowedByScopes(plan.plane, firstStep.actionKey, scopeBindings)
      if (!planeAllowed || !actionAllowed) {
        await incrementProtocolMetric({ metricName: 'execution_blocked_missing_scope_7d', organizationId: orgId }).catch(() => {})
        const explanation = explainExecutionWithCodes({
          decisionCode: 'blocked_by_scope',
          reasonCode: 'missing_scope_binding',
          operationalState: operational,
          manualLoginRequired: false,
        })
        return NextResponse.json({
          ok: true,
          decision: 'blocked_by_scope',
          plane: plan.plane,
          stepsPlanned: plan.steps.length,
          stepsEnqueued: 0,
          manualLoginRequired: false,
          reasonCode: 'missing_scope_binding',
          reason_statement: explanation.reason_statement,
          explanation,
        })
      }
      
      // Check safe mode (destructive actions blocked)
      if (!isActionAllowedInSafeMode(firstStep.actionKey)) {
        const explanation = explainExecutionWithCodes({
          decisionCode: 'blocked_safe_mode',
          reasonCode: 'safe_mode_blocked',
          operationalState: operational,
          manualLoginRequired: false,
        })
        return NextResponse.json({
          ok: true,
          decision: 'blocked_safe_mode',
          plane: plan.plane,
          stepsPlanned: plan.steps.length,
          stepsEnqueued: 0,
          manualLoginRequired: false,
          reasonCode: 'safe_mode_blocked',
          reason_statement: explanation.reason_statement,
          explanation,
        })
      }
    }

    // Compute plan hash for reproducibility
    const planHash = computePlanHash({
      subjectType,
      subjectFingerprint,
      desiredState: desiredStateResolved,
      scopes: {
        allowedActionKeys: scopeBindings.flatMap(s => s.allowedActionKeys).filter(Boolean),
        allowedPlanes: scopeAllowedPlanes,
      },
      guardianMode,
    })

    // AOR: Resolve role before ICIN; recommend wait or observe only when appropriate
    try {
      const serviceSupabase = createServiceClient()
      const subjHash = subjectHash(subjectType, subjectFingerprint)
      const orgHash = computeOrgIdHash(orgId)
      const actionFamily = getActionFamily(firstStep.actionKey)
      const { data: coordRow } = await serviceSupabase
        .from('cross_org_subjects')
        .select('coordination_level')
        .eq('subject_hash', subjHash)
        .maybeSingle()
      const coordinationLevel = (coordRow as { coordination_level?: string } | null)?.coordination_level ?? 'isolated'
      const roleResult = await resolveLocalRole(serviceSupabase, {
        subjectHash: subjHash,
        actionFamily,
        localOrgHash: orgHash,
        coordinationLevel: coordinationLevel as 'isolated' | 'observed' | 'aligned' | 'synchronized',
      })
      if (roleResult.recommendedBehavior === 'wait_for_other') {
        const explanation = explainExecutionWithCodes({
          decisionCode: 'waiting_for_preferred_executor',
          reasonCode: 'waiting_for_preferred_executor',
          operationalState: operational,
          manualLoginRequired: false,
        })
        return NextResponse.json({
          ok: true,
          decision: 'waiting_for_preferred_executor',
          plane: plan.plane,
          stepsPlanned: plan.steps.length,
          stepsEnqueued: 0,
          manualLoginRequired: false,
          reasonCode: 'waiting_for_preferred_executor',
          reason_statement: explanation.reason_statement,
          explanation,
        })
      }
      if (roleResult.recommendedBehavior === 'observe_only') {
        const explanation = explainExecutionWithCodes({
          decisionCode: 'observing_by_design',
          reasonCode: 'observing_by_design',
          operationalState: operational,
          manualLoginRequired: false,
        })
        return NextResponse.json({
          ok: true,
          decision: 'observing_by_design',
          plane: 'none',
          stepsPlanned: plan.steps.length,
          stepsEnqueued: 0,
          manualLoginRequired: false,
          reasonCode: 'observing_by_design',
          reason_statement: explanation.reason_statement,
          explanation,
        })
      }
    } catch {
      // Best-effort; proceed with execution if AOR fails
    }

    // ICIN: Preflight broadcast + negotiation before execution
    let icinDelayed = false
    try {
      const serviceSupabase = createServiceClient()
      const subjHash = subjectHash(subjectType, subjectFingerprint)
      const orgHash = computeOrgIdHash(orgId)
      const behaviorModeMap = { verify: 'observe' as const, assisted: 'assist' as const, passive: 'rely' as const, delegated: 'delegate' as const }
      const mode = behaviorModeMap[behaviorMode as keyof typeof behaviorModeMap] ?? 'observe'
      const { data: coordRow } = await serviceSupabase
        .from('cross_org_subjects')
        .select('coordination_level')
        .eq('subject_hash', subjHash)
        .maybeSingle()
      const coordinationLevel = (coordRow as { coordination_level?: string } | null)?.coordination_level ?? 'isolated'
      const intentType = INTENT_TYPE_ALLOWLIST.includes(firstStep.actionKey as any)
        ? (firstStep.actionKey as (typeof INTENT_TYPE_ALLOWLIST)[number])
        : 'update_state'

      const broadcastResult = await broadcastPreflightIntent(serviceSupabase, {
        orgId,
        subjectType,
        subjectFingerprint,
        intentType,
        actionKey: firstStep.actionKey,
        desiredState: desiredStateResolved,
        planeHint: plan.plane,
        behaviorMode: mode,
        coordinationLevel: coordinationLevel as 'isolated' | 'observed' | 'aligned' | 'synchronized',
        confidence: 0.7,
      })

      const negotiation = await evaluatePreflightNegotiation(serviceSupabase, {
        subjectHash: broadcastResult.subject_hash,
        canonicalIntentHash: broadcastResult.canonical_intent_hash,
        localOrgHash: orgHash,
        localBehaviorMode: mode,
        coordinationLevel: coordinationLevel as 'isolated' | 'observed' | 'aligned' | 'synchronized',
        localConfidence: 0.7,
        intentType,
        actionKey: firstStep.actionKey,
      })

      if (negotiation.shouldDelay) {
        icinDelayed = true
        await recordFeedEvent(supabase, {
          organizationId: orgId,
          sourceType: 'sidecar',
          subjectType,
          subjectFingerprint,
          humanSummary: CALM_STATEMENTS.waitingOtherSystemConfirmation,
          status: 'info',
        }).catch(() => {})
        const explanation = explainExecutionWithCodes({
          decisionCode: 'delayed_by_coordination',
          reasonCode: 'delayed_by_coordination',
          operationalState: operational,
          manualLoginRequired: false,
        })
        return NextResponse.json({
          ok: true,
          decision: 'delayed_by_coordination',
          plane: plan.plane,
          stepsPlanned: plan.steps.length,
          stepsEnqueued: 0,
          manualLoginRequired: false,
          reasonCode: negotiation.reasonCode,
          reason_statement: explanation.reason_statement,
          explanation,
          coordinationWarning: explanation.why,
        })
      }
    } catch {
      // Best-effort; proceed with execution if ICIN fails
    }

    const result = await safeExecute({
      organizationId: orgId,
      subjectType,
      subjectFingerprint,
      plan,
      connectionId,
      deviceId: payload.deviceId,
      requestIdempotencyKey: reqKey,
      planHash, // Pass plan hash for storage
    }, { supabase, circuitKey: `${orgId}:${subjectType}` })

    if (result.routed && usedSkill) {
      const runId = await recordSkillRun(supabase, {
        organizationId: orgId,
        skillId: usedSkill.id,
        plane: result.plane ?? plan.plane,
        status: 'enqueued',
      }).catch(() => '')
      if (runId) await touchSkillLastUsed(supabase, usedSkill.id).catch(() => {})
      await recordFeedEvent(supabase, {
        organizationId: orgId,
        sourceType: 'runtime',
        subjectType,
        subjectFingerprint,
        humanSummary: `Using learned skill: ${usedSkill.name}`,
        status: 'info',
      }).catch(() => {})
    }

    if (result.routed) {
      // AOR: record execution for role learning
      try {
        const serviceSupabase = createServiceClient()
        const subjHash = subjectHash(subjectType, subjectFingerprint)
        const orgHash = computeOrgIdHash(orgId)
        const actionFamily = getActionFamily(plan.steps[0].actionKey)
        await recordExecution(serviceSupabase, subjHash, orgHash, actionFamily)
      } catch { /* best-effort */ }

      // MDCE: when user runs safe steps and intent exists, ensure delegated completion session
      const { data: pendingIntent } = await supabase
        .from('operational_intents')
        .select('id')
        .eq('organization_id', orgId)
        .eq('subject_type', subjectType)
        .eq('subject_fingerprint', subjectFingerprint)
        .eq('status', 'pending')
        .limit(1)
        .maybeSingle()
      if (pendingIntent?.id) {
        const attentionLevel = await computeAttentionLevel(supabase, orgId).catch(() => 'observe' as const)
        await ensureActiveSession(supabase, {
          organizationId: orgId,
          subjectType,
          subjectFingerprint,
          intentId: (pendingIntent as { id: string }).id,
          attentionLevelSnapshot: attentionLevel,
          completionGoalState: 'completed',
        }).catch(() => {})
      }

      const explanation = explainExecutionWithCodes({
        decisionCode: 'enqueued',
        reasonCode: undefined,
        operationalState: operational,
        manualLoginRequired: result.manualLoginRequired,
        whatHappened: 'Execution queued.',
      })
      return NextResponse.json({
        ok: true,
        decision: 'enqueued',
        plane: result.plane ?? plan.plane,
        idempotencyKey: reqKey,
        usedSkill: usedSkill ?? undefined,
        stepsPlanned: plan.steps.length,
        stepsEnqueued: 1,
        manualLoginRequired: result.manualLoginRequired,
        reasonCode: undefined,
        reason_statement: explanation.reason_statement,
        explanation,
        plannerMetadata: plannerMetadata ?? (plan.plannerMetadata
          ? {
              proposed: plan.plannerMetadata.planSource === 'agent_planner' || plan.plannerMetadata.planSource === 'skill',
              accepted: !plan.plannerMetadata.rejectionReason,
              rejectionReasonCode: plan.plannerMetadata.rejectionReason ? undefined : undefined,
              safeFallbackUsed: !!plan.plannerMetadata.rejectionReason,
            }
          : undefined),
        coordinationWarning, // ACL: Include coordination warning
        planHash, // Include plan hash in response
      })
    }

    const finalDecision = result.error === 'missing_scope_binding' ? 'blocked_by_scope' : 'no_plan'
    const explanation = explainExecutionWithCodes({
      decisionCode: finalDecision,
      reasonCode: result.error,
      operationalState: operational,
      manualLoginRequired: result.manualLoginRequired,
    })
    return NextResponse.json({
      ok: true,
      decision: finalDecision,
      plane: result.plane ?? plan.plane,
      idempotencyKey: reqKey,
      usedSkill: usedSkill ?? undefined,
      stepsPlanned: plan.steps.length,
      stepsEnqueued: 0,
      manualLoginRequired: result.manualLoginRequired,
      reasonCode: result.error,
      reason_statement: explanation.reason_statement,
      explanation,
      plannerMetadata: plannerMetadata ?? (plan.plannerMetadata
        ? {
            proposed: plan.plannerMetadata.planSource === 'agent_planner' || plan.plannerMetadata.planSource === 'skill',
            accepted: !plan.plannerMetadata.rejectionReason,
            rejectionReasonCode: plan.plannerMetadata.rejectionReason ? undefined : undefined,
            safeFallbackUsed: !!plan.plannerMetadata.rejectionReason,
          }
        : undefined),
      coordinationWarning, // ACL: Include coordination warning
    })
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Internal error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
