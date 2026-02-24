/**
 * ExecutionOS v3.2 — Operator loop. Authority-granted intents only. Creates approvals when stalling (no silent skip).
 * One step per intent per cycle. All execution via routeExecutionPlan.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { getSystemProtocolMode } from '@/lib/guardian/mode'
import { checkExecutionStatus } from '@/lib/execution/kill-switch'
import { checkBudgetExceeded } from '@/lib/execution/budgets'
import { buildOperationalState } from '@/lib/standard/state-primitive'
import { computeExecutionPlan } from '@/lib/execution/plan/plan-engine'
import { safeExecute } from '@/lib/execution/safe-execute'
import { recordFeedEvent } from '@/lib/execution/feed-writer'
import { getSubjectDrift } from '@/lib/clearing/drift-detection'
import { getRelianceForSubject } from '@/lib/reliance/engine'
import { computeAttentionLevel } from '@/lib/attention/attention-level'
import { getScopesForConnection, getScopesForDevice, isPlaneAllowedByScopes } from '@/lib/execution/scopes'
import { observeExecutionPattern } from '@/lib/skills/pattern-observer'
import { createApprovalRequest } from '@/lib/operator/approvals'
import { hasAuthorityGrant } from '@/lib/operator/authority-grants'
import { suggestBillingGoalIfNeeded } from '@/lib/goals/background-suggestions'
import { runSurfaceObserversForOrg } from '@/lib/surface/observer-engine'
import { listContractsForOrg, ensureDerivedGoalsForContract } from '@/lib/contracts/contracts-engine'
import { getOrganizationFeatures } from '@/lib/monetization/feature-flags'
import { CALM_STATEMENTS } from '@/lib/ux/calm-language'
import type { ExecutionPlane } from '@/lib/execution/plan/plan-engine'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const
export const dynamic = 'force-dynamic'

const MAX_INTENTS_PER_CYCLE = 20
const MIN_BACKOFF_MS = 60_000

function desiredStateAligned(
  desiredStateJson: Record<string, unknown>,
  operationalState: { state?: string; finality?: string; canonical?: boolean } | null
): boolean {
  if (!operationalState) return false
  const intentType = desiredStateJson.intent_type
  if (intentType === 'complete' && operationalState.canonical && (operationalState.finality === 'firm' || operationalState.finality === 'irreversible')) {
    return true
  }
  if (intentType === 'maintain' && operationalState.state && operationalState.canonical) {
    return true
  }
  return false
}

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = createServiceClient()
  const now = new Date().toISOString()
  const nowMs = Date.now()
  let processed = 0
  let executed = 0
  let skipped = 0

  const { mode: guardianMode } = await getSystemProtocolMode()
  if (guardianMode === 'halted' || guardianMode === 'unsafe') {
    return NextResponse.json({ ok: true, skipped: 'guardian', processed: 0, executed: 0 })
  }

  const { data: intents } = await supabase
    .from('intents')
    .select('id, organization_id, subject_type, subject_fingerprint, subject_hash, intent_type, desired_state_json, allowed_planes, risk_threshold, approval_mode, updated_at')
    .eq('active', true)
    .eq('authority_granted', true)
    .order('updated_at', { ascending: true })
    .limit(MAX_INTENTS_PER_CYCLE)

  if (!intents?.length) {
    return NextResponse.json({ ok: true, processed: 0, executed: 0 })
  }

  const orgIdsFromIntents = [...new Set((intents as { organization_id: string }[]).map((i) => i.organization_id))]
  for (const orgId of orgIdsFromIntents) {
    const contracts = await listContractsForOrg(supabase, orgId)
    for (const contract of contracts) {
      await ensureDerivedGoalsForContract(supabase, orgId, contract).catch(() => {})
    }
  }

  for (const intent of intents as Array<{
    id: string
    organization_id: string
    subject_type: string
    subject_fingerprint: string
    subject_hash: string
    intent_type: string
    desired_state_json: Record<string, unknown>
    allowed_planes: string[]
    risk_threshold: number
    approval_mode: string
    updated_at: string
  }>) {
    if (intent.approval_mode === 'always_confirm') {
      const features = await getOrganizationFeatures(supabase, intent.organization_id)
      const actionFamilyGrantsAllowed = features.audit_export || features.economic_weight
      const hasGrant = actionFamilyGrantsAllowed
        ? await hasAuthorityGrant(supabase, intent.organization_id, intent.subject_hash, 'operator_step').catch(() => false)
        : false
      if (!hasGrant) {
        await createApprovalRequest(supabase, {
          organization_id: intent.organization_id,
          intent_id: intent.id,
          subject_type: intent.subject_type,
          subject_fingerprint: intent.subject_fingerprint,
          subject_hash: intent.subject_hash,
          approval_type: 'confirm_once',
          requested_action_family: 'operator_step',
          reason_code: 'approval_mode_always_confirm',
          reason_statement: CALM_STATEMENTS.approvalRequired,
          explanation: { what: 'Step requires confirmation.', why: 'Approval mode is always confirm.', next: 'Approve in Action required.', responsibility: 'Operator' },
        }).catch(() => {})
        await recordFeedEvent(supabase, {
          organizationId: intent.organization_id,
          sourceType: 'runtime',
          subjectType: intent.subject_type,
          subjectFingerprint: intent.subject_fingerprint,
          humanSummary: CALM_STATEMENTS.approvalRequired,
          status: 'blocked',
        }).catch(() => {})
        await supabase.from('intents').update({ updated_at: now }).eq('id', intent.id)
        skipped++
        continue
      }
    }
    const orgId = intent.organization_id
    const backoffOk = nowMs - new Date(intent.updated_at).getTime() >= MIN_BACKOFF_MS
    if (!backoffOk) {
      skipped++
      continue
    }

    const executionStatus = await checkExecutionStatus(supabase, orgId)
    if (!executionStatus.allowed) {
      await createApprovalRequest(supabase, {
        organization_id: orgId,
        intent_id: intent.id,
        subject_type: intent.subject_type,
        subject_fingerprint: intent.subject_fingerprint,
        subject_hash: intent.subject_hash,
        approval_type: 'confirm_once',
        requested_action_family: 'access_required',
        reason_code: 'execution_not_allowed',
        reason_statement: CALM_STATEMENTS.accessRequiredToContinue,
        explanation: { what: 'Execution is paused.', why: 'Access or reauth required.', next: 'Resolve in Action required.', responsibility: 'Operator' },
      }).catch(() => {})
      await recordFeedEvent(supabase, {
        organizationId: orgId,
        sourceType: 'runtime',
        subjectType: intent.subject_type,
        subjectFingerprint: intent.subject_fingerprint,
        humanSummary: CALM_STATEMENTS.accessRequiredToContinue,
        status: 'blocked',
      }).catch(() => {})
      await supabase.from('intents').update({ updated_at: now }).eq('id', intent.id)
      processed++
      continue
    }

    const budgetCheck = await checkBudgetExceeded(supabase, orgId, 'actions_per_hour')
    if (budgetCheck.exceeded) {
      await supabase.from('intents').update({ updated_at: now }).eq('id', intent.id)
      processed++
      continue
    }

    let operational: Awaited<ReturnType<typeof buildOperationalState>> | null = null
    try {
      operational = await buildOperationalState({
        organizationId: orgId,
        subjectType: intent.subject_type,
        subjectFingerprint: intent.subject_fingerprint,
      })
    } catch {
      await createApprovalRequest(supabase, {
        organization_id: orgId,
        intent_id: intent.id,
        subject_type: intent.subject_type,
        subject_fingerprint: intent.subject_fingerprint,
        subject_hash: intent.subject_hash,
        approval_type: 'confirm_once',
        requested_action_family: 'build_state',
        reason_code: 'operational_state_unavailable',
        reason_statement: CALM_STATEMENTS.accessRequiredToContinue,
        explanation: { what: 'State could not be built.', why: 'Missing system or reference.', next: 'Connect provider or retry.', responsibility: 'Operator' },
      }).catch(() => {})
      await recordFeedEvent(supabase, {
        organizationId: orgId,
        sourceType: 'runtime',
        subjectType: intent.subject_type,
        subjectFingerprint: intent.subject_fingerprint,
        humanSummary: CALM_STATEMENTS.accessRequiredToContinue,
        status: 'blocked',
      }).catch(() => {})
      await supabase.from('intents').update({ updated_at: now }).eq('id', intent.id)
      processed++
      continue
    }

    if (!operational) {
      processed++
      continue
    }

    if (desiredStateAligned(intent.desired_state_json, operational)) {
      if (intent.intent_type === 'complete') {
        await supabase.from('intents').update({ active: false, updated_at: now }).eq('id', intent.id)
      } else {
        await supabase.from('intents').update({ updated_at: now }).eq('id', intent.id)
      }
      processed++
      continue
    }

    const reliance = await getRelianceForSubject(supabase, intent.subject_hash)
    const driftStatus = await getSubjectDrift(supabase, intent.subject_hash, reliance?.reliance_level ?? 'verify')
    if (driftStatus === 'diverged') {
      const isBilling = intent.subject_type === 'billing_profile'
      const reasonStatement = isBilling ? 'Allow Operator to maintain billing alignment.' : CALM_STATEMENTS.approvalRequired
      await createApprovalRequest(supabase, {
        organization_id: orgId,
        intent_id: intent.id,
        subject_type: intent.subject_type,
        subject_fingerprint: intent.subject_fingerprint,
        subject_hash: intent.subject_hash,
        approval_type: 'execute_step',
        requested_action_family: 'repair_drift',
        reason_code: 'drift_diverged',
        reason_statement: reasonStatement,
        explanation: { what: 'Drift detected.', why: 'Reconciliation may be required.', next: 'Approve to allow operator to resolve.', responsibility: 'Operator' },
      }).catch(() => {})
      await recordFeedEvent(supabase, {
        organizationId: orgId,
        sourceType: 'runtime',
        subjectType: intent.subject_type,
        subjectFingerprint: intent.subject_fingerprint,
        humanSummary: 'Drift detected. Reconciliation may be required.',
        status: 'blocked',
      }).catch(() => {})
      await supabase.from('intents').update({ updated_at: now }).eq('id', intent.id)
      processed++
      continue
    }

    const attentionLevel = await computeAttentionLevel(supabase, orgId).catch(() => 'observe' as const)
    const { data: connRow } = await supabase
      .from('org_connections')
      .select('id')
      .eq('organization_id', orgId)
      .eq('status', 'active')
      .limit(1)
      .maybeSingle()
    const connectionId = (connRow as { id: string } | null)?.id ?? null
    const { data: deviceRow } = await supabase
      .from('sidecar_device_registrations')
      .select('device_id')
      .eq('organization_id', orgId)
      .is('revoked_at', null)
      .limit(1)
      .maybeSingle()
    const deviceId = (deviceRow as { device_id?: string } | null)?.device_id ?? null
    const scopeBindings = [
      ...(connectionId ? await getScopesForConnection(supabase, connectionId) : []),
      ...(deviceId ? await getScopesForDevice(supabase, orgId, deviceId, false) : []),
    ]
    const scopeAllowedPlanes: ExecutionPlane[] = (['connectors', 'sidecar', 'runtime_node'] as const).filter((p) =>
      isPlaneAllowedByScopes(p, scopeBindings)
    )
    if (scopeAllowedPlanes.length === 0) {
      await createApprovalRequest(supabase, {
        organization_id: orgId,
        intent_id: intent.id,
        subject_type: intent.subject_type,
        subject_fingerprint: intent.subject_fingerprint,
        subject_hash: intent.subject_hash,
        approval_type: 'enable_scope',
        requested_action_family: 'execution_scope',
        reason_code: 'no_scopes_enabled',
        reason_statement: CALM_STATEMENTS.accessRequiredToContinue,
        explanation: { what: 'No execution scopes enabled.', why: 'Enable scopes to continue.', next: 'Enable in execution settings.', responsibility: 'Operator' },
      }).catch(() => {})
      await recordFeedEvent(supabase, {
        organizationId: orgId,
        sourceType: 'runtime',
        subjectType: intent.subject_type,
        subjectFingerprint: intent.subject_fingerprint,
        humanSummary: CALM_STATEMENTS.noScopesEnabled,
        status: 'blocked',
      }).catch(() => {})
      await supabase.from('intents').update({ updated_at: now }).eq('id', intent.id)
      processed++
      continue
    }

    const plan = await computeExecutionPlan({
      operational,
      guardianMode,
      organizationId: orgId,
      connectionId,
      deviceId,
      runtimeNodeAvailable: false,
      behaviorMode: attentionLevel === 'delegate' ? 'delegated' : 'assisted',
      intentExistsForSubject: true,
      scopeAllowedPlanes,
    })

    if (plan.plane === 'none' || !plan.steps.length) {
      const approvalType = plan.manualLoginRequired ? 'connect_provider' : 'confirm_once'
      const reason = plan.manualLoginRequired ? CALM_STATEMENTS.signInRequired : CALM_STATEMENTS.approvalRequired
      await createApprovalRequest(supabase, {
        organization_id: orgId,
        intent_id: intent.id,
        subject_type: intent.subject_type,
        subject_fingerprint: intent.subject_fingerprint,
        subject_hash: intent.subject_hash,
        approval_type: approvalType as 'connect_provider' | 'confirm_once',
        requested_action_family: plan.manualLoginRequired ? 'sign_in' : 'operator_step',
        reason_code: plan.manualLoginRequired ? 'manual_login_required' : 'plan_none_or_empty',
        reason_statement: reason,
        explanation: { what: plan.manualLoginRequired ? 'Sign in required.' : 'No step available.', why: plan.reason ?? 'Complete sign-in or enable provider.', next: 'Action required.', responsibility: 'Operator' },
      }).catch(() => {})
      await recordFeedEvent(supabase, {
        organizationId: orgId,
        sourceType: 'runtime',
        subjectType: intent.subject_type,
        subjectFingerprint: intent.subject_fingerprint,
        humanSummary: reason,
        status: 'blocked',
      }).catch(() => {})
      await supabase.from('intents').update({ updated_at: now }).eq('id', intent.id)
      processed++
      continue
    }

    const firstStep = plan.steps[0]
    if (firstStep?.nonDestructiveOnly && intent.approval_mode === 'confirm_once') {
      const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()
      const { count } = await supabase
        .from('execution_feed_events')
        .select('id', { count: 'exact', head: true })
        .eq('organization_id', orgId)
        .eq('subject_type', intent.subject_type)
        .eq('subject_fingerprint', intent.subject_fingerprint)
        .eq('status', 'executed')
        .gte('created_at', since)
      if ((count ?? 0) >= 5) {
        await supabase
          .from('intents')
          .update({ approval_mode: 'auto', updated_at: now })
          .eq('id', intent.id)
        await recordFeedEvent(supabase, {
          organizationId: orgId,
          sourceType: 'runtime',
          subjectType: intent.subject_type,
          subjectFingerprint: intent.subject_fingerprint,
          humanSummary: CALM_STATEMENTS.operatorHandlesAutomatically,
          status: 'info',
        }).catch(() => {})
      }
    }
    if (firstStep && !firstStep.nonDestructiveOnly && intent.approval_mode !== 'auto') {
      await createApprovalRequest(supabase, {
        organization_id: orgId,
        intent_id: intent.id,
        subject_type: intent.subject_type,
        subject_fingerprint: intent.subject_fingerprint,
        subject_hash: intent.subject_hash,
        approval_type: 'destructive_step',
        requested_action_family: firstStep.actionKey,
        requested_action_key: firstStep.actionKey,
        reason_code: 'destructive_requires_approval',
        reason_statement: CALM_STATEMENTS.approvalRequired,
        explanation: { what: 'Step may change data.', why: 'Approval mode requires confirmation.', next: 'Approve in Action required.', responsibility: 'Operator' },
      }).catch(() => {})
      await recordFeedEvent(supabase, {
        organizationId: orgId,
        sourceType: 'runtime',
        subjectType: intent.subject_type,
        subjectFingerprint: intent.subject_fingerprint,
        humanSummary: CALM_STATEMENTS.approvalRequired,
        status: 'blocked',
      }).catch(() => {})
      await supabase.from('intents').update({ updated_at: now }).eq('id', intent.id)
      processed++
      continue
    }

    const routeResult = await safeExecute({
      organizationId: orgId,
      subjectType: intent.subject_type,
      subjectFingerprint: intent.subject_fingerprint,
      plan,
      connectionId,
      deviceId,
    }, { supabase, circuitKey: `routine:${orgId}` })

    if (routeResult.routed && plan.steps[0]) {
      observeExecutionPattern(supabase, orgId, intent.subject_hash, plan.steps[0].actionKey, {
        subjectType: intent.subject_type,
        subjectFingerprint: intent.subject_fingerprint,
        success: true,
      }).catch(() => {})
    } else if (routeResult.manualLoginRequired) {
      await createApprovalRequest(supabase, {
        organization_id: orgId,
        intent_id: intent.id,
        subject_type: intent.subject_type,
        subject_fingerprint: intent.subject_fingerprint,
        subject_hash: intent.subject_hash,
        approval_type: 'connect_provider',
        requested_action_family: 'sign_in',
        reason_code: 'manual_login_required',
        reason_statement: CALM_STATEMENTS.signInRequired,
        explanation: { what: 'Sign in required.', why: 'Complete sign-in in the tab, then continue.', next: 'Action required.', responsibility: 'Operator' },
      }).catch(() => {})
      await recordFeedEvent(supabase, {
        organizationId: orgId,
        sourceType: 'runtime',
        subjectType: intent.subject_type,
        subjectFingerprint: intent.subject_fingerprint,
        humanSummary: CALM_STATEMENTS.signInRequired,
        status: 'blocked',
      }).catch(() => {})
    }

    await supabase.from('intents').update({ updated_at: now }).eq('id', intent.id)
    processed++
    if (routeResult.routed) executed++
  }

  const orgIds = [...new Set((intents ?? []).map((i) => (i as { organization_id: string }).organization_id))]
  for (const orgId of orgIds) {
    await suggestBillingGoalIfNeeded(supabase, orgId).catch(() => {})
    await runSurfaceObserversForOrg(supabase, orgId).catch(() => {})
    const { scanSoloSignals, suggestionToWhy } = await import('@/lib/v13_3/solo-observer')
    const { recordGrowthEvent } = await import('@/lib/metrics/growth-metrics')
    const suggestions = await scanSoloSignals(supabase, orgId).catch(() => [])
    for (const s of suggestions) {
      const { createApprovalRequest } = await import('@/lib/operator/approvals')
      const { data: existing } = await supabase
        .from('operator_approvals')
        .select('id')
        .eq('organization_id', orgId)
        .eq('approval_type', 'suggest_autofix')
        .eq('status', 'pending')
        .maybeSingle()
      if (existing) continue
      const subjectFingerprint = ('subject_fingerprint' in s ? (s as { subject_fingerprint?: string }).subject_fingerprint : undefined) ?? `solo|billing|${orgId}`
      const computedHash = (await import('crypto')).createHash('sha256').update(`billing_profile|${subjectFingerprint}`).digest('hex')
      const subjectHash = ('subject_hash' in s ? (s as { subject_hash?: string }).subject_hash : undefined) ?? computedHash
      const { created } = await createApprovalRequest(supabase, {
        organization_id: orgId,
        subject_type: s.subject_type,
        subject_fingerprint: subjectFingerprint,
        subject_hash: subjectHash,
        approval_type: 'suggest_autofix',
        requested_action_family: s.action_family,
        reason_code: s.reason_code,
        reason_statement: suggestionToWhy(s.summary),
        explanation: { what: s.summary, why: suggestionToWhy(s.summary), responsibility: 'Operator' },
      }).catch(() => ({ id: '', created: false }))
      if (created) await recordGrowthEvent(supabase, orgId, 'solo_autofix_suggested').catch(() => {})
    }
  }

  return NextResponse.json({ ok: true, processed, executed, skipped })
}
