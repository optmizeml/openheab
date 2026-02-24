/**
 * Mobile Execute — INTERNAL_UI. Session auth. Forces availablePlanes = connectors only.
 * When only sidecar would be available: manual_login_required "This step requires browser access on a paired device."
 */

import { createHash } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { buildOperationalState } from '@/lib/standard/state-primitive'
import { evaluateExecutionContract } from '@/lib/kernel/trust-kernel'
import { getScopesForConnection, isPlaneAllowedByScopes } from '@/lib/execution/scopes'
import { computeExecutionPlan } from '@/lib/execution/plan/plan-engine'
import { safeExecute } from '@/lib/execution/safe-execute'
import { explainExecutionWithCodes } from '@/lib/explanation'
import { buildExecutionIdempotencyKey } from '@/lib/execution/idempotency'
import { checkBudgetExceeded } from '@/lib/execution/budgets'
import { signResumeToken, buildResumeUrl } from '@/lib/resume/resume-token'
import { computeSubjectHash } from '@/lib/coordination/subject-hash'
import type { ExecutionPlane } from '@/lib/execution/scopes'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

const MOBILE_PLANES: ExecutionPlane[] = ['connectors']

function buildMobileIdempotencyKey(params: {
  orgId: string
  subjectType: string
  subjectFingerprint: string
  mode: string
}): string {
  const actionKeySequenceHash = createHash('sha256')
    .update(`mobile:${params.mode}`)
    .digest('hex')
    .slice(0, 16)
  return buildExecutionIdempotencyKey({
    orgId: params.orgId,
    subjectType: params.subjectType,
    subjectFingerprint: params.subjectFingerprint,
    executionEventId: null,
    intentId: null,
    plane: 'connectors',
    mode: params.mode as 'skill' | 'next' | 'all_safe',
    actionKeySequenceHash,
  })
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized', decision: 'blocked_guardian' }, { status: 401 })
    }

    const body = await request.json().catch(() => ({})) as {
      org_id?: string
      subject_type?: string
      subject_fingerprint?: string
      mode?: string
    }
    const subjectType = body.subject_type ?? 'web_tab'
    const subjectFingerprint = body.subject_fingerprint ?? ''
    const mode = ['next', 'all_safe', 'skill'].includes(body.mode ?? '') ? body.mode! : 'all_safe'

    let orgId = body.org_id
    if (!orgId) {
      const { data: member } = await supabase
        .from('organization_members')
        .select('organization_id')
        .eq('user_id', user.id)
        .limit(1)
        .maybeSingle()
      orgId = (member as { organization_id?: string } | null)?.organization_id ?? undefined
    }
    if (!orgId) {
      return NextResponse.json({ error: 'Organization required', decision: 'blocked_guardian' }, { status: 403 })
    }

    const { data: orgMember } = await supabase
      .from('organization_members')
      .select('organization_id')
      .eq('organization_id', orgId)
      .eq('user_id', user.id)
      .maybeSingle()
    if (!orgMember) {
      return NextResponse.json({ error: 'Organization not found or access denied', decision: 'blocked_guardian' }, { status: 403 })
    }

    const operational = await buildOperationalState({
      organizationId: orgId,
      subjectType,
      subjectFingerprint,
    })
    if (!operational) {
      return NextResponse.json({ error: 'State unavailable', decision: 'blocked_guardian' }, { status: 503 })
    }
    const kernelResult = await evaluateExecutionContract(createServiceClient(), {
      organizationId: orgId,
      operationalState: operational,
      budgetMetric: 'sidecar_runs_per_hour',
      plane: 'connectors',
    })
    if (!kernelResult.allowed) {
      const explanation = explainExecutionWithCodes({
        decisionCode: kernelResult.decisionCode,
        reasonCode: kernelResult.reasonCode ?? kernelResult.decisionCode,
        operationalState: operational,
        manualLoginRequired: false,
      })
      return NextResponse.json({
        ok: true,
        decision: kernelResult.decisionCode,
        plane: 'none',
        stepsPlanned: 0,
        stepsEnqueued: 0,
        manualLoginRequired: false,
        reasonCode: kernelResult.reasonCode,
        reason_statement: explanation.reason_statement,
        explanation,
      })
    }

    const service = createServiceClient()
    const { data: connRow } = await service
      .from('org_connections')
      .select('id')
      .eq('organization_id', orgId)
      .eq('status', 'active')
      .limit(1)
      .maybeSingle()
    const connectionId = (connRow as { id: string } | null)?.id ?? null

    if (!connectionId) {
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
        reason_statement: 'This step requires browser access on a paired device.',
        resume_token,
        resume_url,
        explanation,
      })
    }

    const scopeBindings = await getScopesForConnection(service, connectionId)
    const scopeAllowedPlanes = MOBILE_PLANES.filter((p) => isPlaneAllowedByScopes(p, scopeBindings))
    const availablePlanes: ExecutionPlane[] = scopeAllowedPlanes.includes('connectors') ? ['connectors'] : []

    if (availablePlanes.length === 0) {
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
        stepsPlanned: 0,
        stepsEnqueued: 0,
        manualLoginRequired: false,
        reason_statement: explanation.reason_statement,
        explanation,
      })
    }

    const budgetCheck = await checkBudgetExceeded(service, orgId, 'sidecar_runs_per_hour').catch(() => ({ exceeded: false }))
    if (budgetCheck.exceeded) {
      const explanation = explainExecutionWithCodes({
        decisionCode: 'blocked_budget',
        reasonCode: 'budget_exceeded',
        operationalState: operational,
        manualLoginRequired: false,
      })
      return NextResponse.json({
        ok: true,
        decision: 'blocked_budget',
        plane: 'none',
        stepsPlanned: 0,
        stepsEnqueued: 0,
        manualLoginRequired: false,
        reason_statement: explanation.reason_statement,
        explanation,
      })
    }

    const guardianMode = kernelResult.guardianMode ?? 'safe'
    const nonDestructiveOnly = kernelResult.nonDestructiveOnly ?? false
    const maxSteps = 3

    const plan = await computeExecutionPlan({
      operational,
      guardianMode,
      organizationId: orgId,
      connectionId,
      deviceId: 'mobile-session',
      runtimeNodeAvailable: false,
      scopeAllowedPlanes,
      intentExistsForSubject: true,
      behaviorMode: 'verify',
      diffResult: {
        status: 'drift',
        repairAllowed: true,
        recommendedRepairPlane: 'cloud',
        reason: 'mobile_execute',
      },
    })

    const slicedPlan =
      mode === 'next'
        ? { ...plan, steps: plan.steps.slice(0, 1) }
        : { ...plan, steps: plan.steps.slice(0, maxSteps) }

    if (slicedPlan.plane === 'none') {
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
        stepsPlanned: slicedPlan.steps.length,
        stepsEnqueued: 0,
        manualLoginRequired: true,
        reasonCode: 'no_sidecar_plane',
        reason_statement: 'This step requires browser access on a paired device.',
        resume_token,
        resume_url,
        explanation,
      })
    }

    const idempotencyKey = buildMobileIdempotencyKey({
      orgId,
      subjectType,
      subjectFingerprint,
      mode,
    })
    const routeResult = await safeExecute({
      organizationId: orgId,
      subjectType,
      subjectFingerprint,
      plan: slicedPlan,
      connectionId,
      deviceId: 'mobile-session',
      requestIdempotencyKey: idempotencyKey,
    }, { supabase, circuitKey: `${orgId}:${subjectType}` })

    const decision = routeResult.routed ? 'enqueued' : (routeResult.error?.startsWith('already_enqueued') ? 'enqueued' : 'no_plan')
    const explanation = explainExecutionWithCodes({
      decisionCode: decision,
      reasonCode: routeResult.error ?? null,
      operationalState: operational,
      manualLoginRequired: routeResult.manualLoginRequired,
    })

    return NextResponse.json({
      ok: true,
      decision,
      plane: routeResult.plane ?? 'connectors',
      stepsPlanned: slicedPlan.steps.length,
      stepsEnqueued: routeResult.routed ? slicedPlan.steps.length : 0,
      manualLoginRequired: routeResult.manualLoginRequired,
      reason_statement: explanation.reason_statement,
      explanation,
    })
  } catch (e) {
    console.error('[Mobile Execute]', e)
    return NextResponse.json({ error: 'Execution unavailable', decision: 'blocked_guardian' }, { status: 500 })
  }
}
