/**
 * ExecutionOS v3.2 — Approve operator approval (INTERNAL_UI). Idempotent. Execution only via routeExecutionPlan.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { requireOrgMembership } from '@/lib/execution-connectors/auth-helpers'
import {
  getApprovalById,
  approveRequest,
  type PendingApprovalRow,
} from '@/lib/operator/approvals'
import { getSystemProtocolMode } from '@/lib/guardian/mode'
import { buildOperationalState } from '@/lib/standard/state-primitive'
import { computeExecutionPlan } from '@/lib/execution/plan/plan-engine'
import { safeExecute } from '@/lib/execution/safe-execute'
import { getScopesForConnection, getScopesForDevice, isPlaneAllowedByScopes } from '@/lib/execution/scopes'
import { storeAuthorityGrant } from '@/lib/operator/authority-grants'
import { getOrganizationFeatures } from '@/lib/monetization/feature-flags'
import { canActivateAdditionalGoal } from '@/lib/monetization/usage-limits'
import { getUserPlan } from '@/lib/billing/plans'
import { createGoalWithIntents, activateGoalAndIntents } from '@/lib/goals/goal-activation'
import { compileGoal } from '@/lib/goals/goal-compiler'
import type { ExecutionPlane } from '@/lib/execution/plan/plan-engine'
import { recordGrowthEvent } from '@/lib/metrics/growth-metrics'
import { autoRetryAfterApproval, autoRetryAfterConnect } from '@/lib/v10/approval-auto-retry'
import { recordFeedEvent } from '@/lib/execution/feed-writer'
import { isCircuitOpen } from '@/lib/v12_3/system-circuit-breaker'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

const SAFE_ACTION_KEYS = ['comment', 'note', 'message', 'attach_reference', 'repair_drift']

async function enableSafeScopes(
  supabase: ReturnType<typeof createClient>,
  organizationId: string
): Promise<void> {
  const { data: connRow } = await supabase
    .from('org_connections')
    .select('id')
    .eq('organization_id', organizationId)
    .eq('status', 'active')
    .limit(1)
    .maybeSingle()
  const connectionId = (connRow as { id: string } | null)?.id ?? null
  if (connectionId) {
    const { data: existing } = await supabase
      .from('execution_scopes_connections')
      .select('scopes_json')
      .eq('connection_id', connectionId)
      .maybeSingle()
    const current = (existing?.scopes_json ?? {}) as { allowed_action_keys?: string[]; allowed_planes?: string[] }
    const updated = {
      allowed_planes: [...new Set([...(current.allowed_planes ?? []), 'connectors'])],
      allowed_action_keys: [...new Set([...(current.allowed_action_keys ?? []), ...SAFE_ACTION_KEYS])],
    }
    await supabase
      .from('execution_scopes_connections')
      .upsert(
        { connection_id: connectionId, scopes_json: updated, updated_at: new Date().toISOString() },
        { onConflict: 'connection_id' }
      )
    return
  }
  const { data: deviceRow } = await supabase
    .from('sidecar_device_registrations')
    .select('device_id')
    .eq('organization_id', organizationId)
    .is('revoked_at', null)
    .limit(1)
    .maybeSingle()
  const deviceId = (deviceRow as { device_id?: string } | null)?.device_id ?? null
  if (deviceId) {
    const { data: existing } = await supabase
      .from('execution_scopes_devices')
      .select('scopes_json')
      .eq('organization_id', organizationId)
      .eq('device_id', deviceId)
      .maybeSingle()
    const current = (existing?.scopes_json ?? {}) as { allowed_action_keys?: string[]; allowed_planes?: string[] }
    const updated = {
      allowed_planes: [...new Set([...(current.allowed_planes ?? []), 'sidecar'])],
      allowed_action_keys: [...new Set([...(current.allowed_action_keys ?? []), ...SAFE_ACTION_KEYS])],
    }
    await supabase
      .from('execution_scopes_devices')
      .upsert(
        {
          organization_id: organizationId,
          device_id: deviceId,
          scopes_json: updated,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'organization_id,device_id' }
      )
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; approvalId: string }> }
) {
  try {
    const { id: organizationId, approvalId } = await params
    const { userId } = await requireOrgMembership(organizationId)
    const supabase = await createClient()
    const service = createServiceClient()

    const row = await getApprovalById(service, organizationId, approvalId)
    if (!row || row.status !== 'pending') {
      return NextResponse.json({ ok: true, redirect_url: null })
    }

    const result = await approveRequest(service, organizationId, approvalId)
    if (!result.ok) {
      return NextResponse.json({ ok: true, redirect_url: null })
    }
    
    // V5.2: Track approval approved
    await recordGrowthEvent(service, organizationId, 'approval_approved').catch(() => {})
    if (result.approval_type === 'allow_operator') {
      await recordGrowthEvent(service, organizationId, 'authority_granted').catch(() => {})
    }

    if (result.approval_type === 'confirm_once' && result.requested_action_family === 'allow_operator' && result.intent_id) {
      const now = new Date().toISOString()
      await service
        .from('intents')
        .update({ authority_granted: true, active: true, updated_at: now })
        .eq('id', result.intent_id)
        .eq('organization_id', organizationId)
      return NextResponse.json({ ok: true, redirect_url: null })
    }

    if (result.approval_type === 'confirm_once' && result.requested_action_family === 'suggest_billing_goal') {
      const goalType = (row.explanation as { goal_type?: string } | null)?.goal_type
      if (goalType === 'billing_access') {
        const compiled = compileGoal('Ensure every paying customer has access')
        const { goal_id } = await createGoalWithIntents(service, organizationId, compiled, 'Ensure every paying customer has access')
        const allowed = await canActivateAdditionalGoal(service, organizationId)
        if (!allowed) {
          const { createApprovalRequest } = await import('@/lib/operator/approvals')
          const { computeSubjectHash } = await import('@/lib/coordination/subject-hash')
          await createApprovalRequest(service, {
            organization_id: organizationId,
            subject_type: 'limit',
            subject_fingerprint: organizationId,
            subject_hash: computeSubjectHash('limit', organizationId),
            approval_type: 'upgrade_required',
            requested_action_family: 'maintain_processes',
            reason_code: 'goal_limit',
            reason_statement: 'Upgrade required to maintain more goals.',
            explanation: { what: 'Active goal limit reached.', responsibility: 'User' },
          })
          return NextResponse.json({ ok: true, redirect_url: '/app/settings/billing' })
        }
        await activateGoalAndIntents(service, organizationId, goal_id)
      }
      return NextResponse.json({ ok: true, redirect_url: null })
    }

    if (result.approval_type === 'suggest_goal') {
      const family = result.requested_action_family
      const createdViaObserver = true
      if (family === 'suggest_skill_goal') {
        const expl = row.explanation as { subject_hash?: string; subject_type?: string; subject_fingerprint?: string } | null
        if (expl?.subject_hash && expl?.subject_fingerprint) {
          const compiled = compileGoal('Maintain outcome')
          const { goal_id } = await createGoalWithIntents(service, organizationId, compiled, 'Handle this automatically next time', { createdViaObserver })
          const allowed = await canActivateAdditionalGoal(service, organizationId)
          if (allowed) await activateGoalAndIntents(service, organizationId, goal_id)
        }
        return NextResponse.json({ ok: true, redirect_url: null })
      }
      const texts: Record<string, string> = {
        suggest_billing_goal: 'Ensure every paying customer has access',
        suggest_support_goal: 'Handle new support tickets',
        suggest_repo_goal: 'Keep deployments healthy',
        suggest_reconciliation_goal: 'Maintain alignment across systems',
      }
      const desc = texts[family] ?? texts.suggest_reconciliation_goal
      const compiled = compileGoal(desc)
      const { goal_id } = await createGoalWithIntents(service, organizationId, compiled, desc, { createdViaObserver })
      const allowed = await canActivateAdditionalGoal(service, organizationId)
      if (!allowed) {
        const { createApprovalRequest } = await import('@/lib/operator/approvals')
        const { computeSubjectHash } = await import('@/lib/coordination/subject-hash')
        await createApprovalRequest(service, {
          organization_id: organizationId,
          subject_type: 'limit',
          subject_fingerprint: organizationId,
          subject_hash: computeSubjectHash('limit', organizationId),
          approval_type: 'upgrade_required',
          requested_action_family: 'maintain_processes',
          reason_code: 'goal_limit',
          reason_statement: 'Upgrade required to maintain more goals.',
          explanation: { what: 'Active goal limit reached.', responsibility: 'User' },
        })
        await recordGrowthEvent(service, organizationId, 'upgrade_prompt_shown').catch(() => {})
        return NextResponse.json({ ok: true, redirect_url: '/app/settings/billing' })
      }
      await activateGoalAndIntents(service, organizationId, goal_id)
      return NextResponse.json({ ok: true, redirect_url: null })
    }

    if (result.approval_type === 'confirm_once' && result.requested_action_family === 'allow_goal') {
      const goalId = (row.explanation as { goal_id?: string } | null)?.goal_id
      if (goalId) {
        const allowed = await canActivateAdditionalGoal(service, organizationId)
        if (!allowed) {
          const { createApprovalRequest } = await import('@/lib/operator/approvals')
          const { computeSubjectHash } = await import('@/lib/coordination/subject-hash')
          await createApprovalRequest(service, {
            organization_id: organizationId,
            subject_type: 'limit',
            subject_fingerprint: organizationId,
            subject_hash: computeSubjectHash('limit', organizationId),
            approval_type: 'upgrade_required',
            requested_action_family: 'maintain_processes',
            reason_code: 'goal_limit',
            reason_statement: 'Upgrade required to maintain more goals.',
            explanation: { what: 'Active goal limit reached.', responsibility: 'User' },
          })
          await recordGrowthEvent(service, organizationId, 'upgrade_prompt_shown').catch(() => {})
          return NextResponse.json({ ok: true, redirect_url: '/app/settings/billing' })
        }
        await activateGoalAndIntents(service, organizationId, goalId)
      }
      return NextResponse.json({ ok: true, redirect_url: null })
    }

    if (result.approval_type === 'suggest_autofix') {
      await recordGrowthEvent(service, organizationId, 'solo_autofix_approved').catch(() => {})
      if (isCircuitOpen('solo_autofix')) {
        return NextResponse.json({ ok: true, redirect_url: null })
      }
      const subjectType = row.subject_type
      const subjectFingerprint = row.subject_fingerprint
      try {
        let operational: Awaited<ReturnType<typeof buildOperationalState>> | null = null
        operational = await buildOperationalState({
          organizationId,
          subjectType,
          subjectFingerprint,
        })
        const { mode: guardianMode } = await getSystemProtocolMode()
        const { data: connRow } = await supabase
          .from('org_connections')
          .select('id')
          .eq('organization_id', organizationId)
          .eq('status', 'active')
          .limit(1)
          .maybeSingle()
        const connectionId = (connRow as { id: string } | null)?.id ?? null
        const { data: deviceRow } = await supabase
          .from('sidecar_device_registrations')
          .select('device_id')
          .eq('organization_id', organizationId)
          .is('revoked_at', null)
          .limit(1)
          .maybeSingle()
        const deviceId = (deviceRow as { device_id?: string } | null)?.device_id ?? null
        const scopeBindings = [
          ...(connectionId ? await getScopesForConnection(service, connectionId) : []),
          ...(deviceId ? await getScopesForDevice(service, organizationId, deviceId, false) : []),
        ]
        const scopeAllowedPlanes: ExecutionPlane[] = (['connectors', 'sidecar', 'runtime_node'] as const).filter(
          (p) => isPlaneAllowedByScopes(p, scopeBindings)
        )
        if (!operational) {
          return NextResponse.json({ ok: true, redirect_url: null })
        }
        const plan = await computeExecutionPlan({
          operational,
          guardianMode,
          organizationId,
          connectionId,
          deviceId,
          runtimeNodeAvailable: false,
          behaviorMode: 'assisted',
          intentExistsForSubject: true,
          scopeAllowedPlanes,
        })
        if (plan.plane !== 'none' && plan.steps.length > 0) {
          await safeExecute({
            organizationId,
            subjectType,
            subjectFingerprint,
            plan,
            connectionId,
            deviceId,
            requestIdempotencyKey: result.request_idempotency_key ?? undefined,
          }, { supabase: service, circuitKey: `solo_autofix:${organizationId}` })
          await recordGrowthEvent(service, organizationId, 'solo_autofix_success').catch(() => {})
          await recordFeedEvent(service, {
            organizationId,
            sourceType: 'autopilot',
            subjectType: row.subject_type,
            subjectFingerprint: row.subject_fingerprint,
            humanSummary: 'Process corrected.',
            status: 'executed',
          }).catch(() => {})
        }
      } catch {
        // Fail closed: no execution bypass
      }
      return NextResponse.json({ ok: true, redirect_url: null })
    }

    if (result.approval_type === 'enable_routine') {
      const routineId = (row.explanation as { routine_id?: string } | null)?.routine_id
      if (routineId) {
        await service
          .from('operator_routines')
          .update({ active: true, updated_at: new Date().toISOString() })
          .eq('id', routineId)
          .eq('organization_id', organizationId)
      }
      return NextResponse.json({ ok: true, redirect_url: null })
    }

    if (result.approval_type === 'enable_pack') {
      const routineIds = (row.explanation as { routine_ids?: string[] } | null)?.routine_ids
      if (Array.isArray(routineIds) && routineIds.length > 0) {
        await service
          .from('operator_routines')
          .update({ active: true, updated_at: new Date().toISOString() })
          .eq('organization_id', organizationId)
          .in('id', routineIds)
      }
      const subjectFp = row.subject_fingerprint ?? ''
      const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
      const { data: recent } = await service
        .from('execution_feed_events')
        .select('id')
        .eq('organization_id', organizationId)
        .eq('human_summary', 'Pack activated.')
        .eq('subject_fingerprint', subjectFp)
        .gte('created_at', since)
        .limit(1)
        .maybeSingle()
      if (!recent) {
        await recordFeedEvent(service, {
          organizationId,
          sourceType: 'autopilot',
          subjectType: row.subject_type,
          subjectFingerprint: subjectFp,
          humanSummary: 'Pack activated.',
          status: 'executed',
        }).catch(() => {})
      }
      return NextResponse.json({ ok: true, redirect_url: null })
    }

    if (result.approval_type === 'routine_action_required') {
      if (isCircuitOpen('routine')) {
        return NextResponse.json({ ok: true, redirect_url: null })
      }
      const subjectType = row.subject_type
      const subjectFingerprint = row.subject_fingerprint
      try {
        let operational: Awaited<ReturnType<typeof buildOperationalState>> | null = null
        operational = await buildOperationalState({
          organizationId,
          subjectType,
          subjectFingerprint,
        })
        const { mode: guardianMode } = await getSystemProtocolMode()
        const { data: connRow } = await supabase
          .from('org_connections')
          .select('id')
          .eq('organization_id', organizationId)
          .eq('status', 'active')
          .limit(1)
          .maybeSingle()
        const connectionId = (connRow as { id: string } | null)?.id ?? null
        const { data: deviceRow } = await supabase
          .from('sidecar_device_registrations')
          .select('device_id')
          .eq('organization_id', organizationId)
          .is('revoked_at', null)
          .limit(1)
          .maybeSingle()
        const deviceId = (deviceRow as { device_id?: string } | null)?.device_id ?? null
        const scopeBindings = [
          ...(connectionId ? await getScopesForConnection(service, connectionId) : []),
          ...(deviceId ? await getScopesForDevice(service, organizationId, deviceId, false) : []),
        ]
        const scopeAllowedPlanes: ExecutionPlane[] = (['connectors', 'sidecar', 'runtime_node'] as const).filter(
          (p) => isPlaneAllowedByScopes(p, scopeBindings)
        )
        if (!operational) {
          return NextResponse.json({ ok: true, redirect_url: null })
        }
        const plan = await computeExecutionPlan({
          operational,
          guardianMode,
          organizationId,
          connectionId,
          deviceId,
          runtimeNodeAvailable: false,
          behaviorMode: 'assisted',
          intentExistsForSubject: true,
          scopeAllowedPlanes,
        })
        if (plan.plane !== 'none' && plan.steps.length > 0) {
          const oneStepPlan = { ...plan, steps: plan.steps.slice(0, 1) }
          await safeExecute({
            organizationId,
            subjectType,
            subjectFingerprint,
            plan: oneStepPlan,
            connectionId,
            deviceId,
            requestIdempotencyKey: result.request_idempotency_key ?? undefined,
          }, { supabase: service, circuitKey: `routine:${organizationId}` })
          await recordFeedEvent(service, {
            organizationId,
            sourceType: 'autopilot',
            subjectType: row.subject_type,
            subjectFingerprint: row.subject_fingerprint,
            humanSummary: 'Routine step completed.',
            status: 'executed',
          }).catch(() => {})
        }
      } catch {
        // Fail closed
      }
      return NextResponse.json({ ok: true, redirect_url: null })
    }

    switch (result.approval_type) {
      case 'enable_scope': {
        await enableSafeScopes(supabase, organizationId)
        return NextResponse.json({ ok: true, redirect_url: null })
      }
      case 'execute_step':
      case 'confirm_once':
      case 'destructive_step': {
        const subjectType = row.subject_type
        const subjectFingerprint = row.subject_fingerprint
        let operational: Awaited<ReturnType<typeof buildOperationalState>> | null = null
        try {
          operational = await buildOperationalState({
            organizationId,
            subjectType,
            subjectFingerprint,
          })
        } catch {
          return NextResponse.json({ ok: true, redirect_url: null })
        }
        const { mode: guardianMode } = await getSystemProtocolMode()
        const { data: connRow } = await supabase
          .from('org_connections')
          .select('id')
          .eq('organization_id', organizationId)
          .eq('status', 'active')
          .limit(1)
          .maybeSingle()
        const connectionId = (connRow as { id: string } | null)?.id ?? null
        const { data: deviceRow } = await supabase
          .from('sidecar_device_registrations')
          .select('device_id')
          .eq('organization_id', organizationId)
          .is('revoked_at', null)
          .limit(1)
          .maybeSingle()
        const deviceId = (deviceRow as { device_id?: string } | null)?.device_id ?? null
        const scopeBindings = [
          ...(connectionId ? await getScopesForConnection(service, connectionId) : []),
          ...(deviceId ? await getScopesForDevice(service, organizationId, deviceId, false) : []),
        ]
        const scopeAllowedPlanes: ExecutionPlane[] = (['connectors', 'sidecar', 'runtime_node'] as const).filter(
          (p) => isPlaneAllowedByScopes(p, scopeBindings)
        )
        if (!operational) {
          return NextResponse.json({ ok: true, redirect_url: null })
        }
        const plan = await computeExecutionPlan({
          operational,
          guardianMode,
          organizationId,
          connectionId,
          deviceId,
          runtimeNodeAvailable: false,
          behaviorMode: 'assisted',
          intentExistsForSubject: true,
          scopeAllowedPlanes,
        })
        if (plan.plane !== 'none' && plan.steps.length > 0) {
          // V11: Immediately run safeExecute after approval (friction collapse)
          await safeExecute({
            organizationId,
            subjectType,
            subjectFingerprint,
            plan,
            connectionId,
            deviceId,
            requestIdempotencyKey: result.request_idempotency_key ?? undefined,
          }, { supabase: service, circuitKey: `${organizationId}:${subjectType}` })
          const features = await getOrganizationFeatures(service, organizationId)
          if (features.audit_export || features.economic_weight) {
            await storeAuthorityGrant(service, organizationId, row.subject_hash, row.requested_action_family, 'intent').catch(() => {})
          }
          
          // V11: Auto-retry for confirm_once (already executed above, but track success)
          if (result.approval_type === 'confirm_once') {
            // Status line will update to "Handled." automatically
            await recordGrowthEvent(service, organizationId, 'approval_approved').catch(() => {})
          }
        }
        const userPlan = await getUserPlan(userId)
        const isGrowthOrHigher = userPlan.tier !== 'FREE'
        const authorityCompression = isGrowthOrHigher && (result.approval_type === 'destructive_step' || result.approval_type === 'confirm_once')
        
        // V5.2: Track authority granted
        // V7: Track authority magic moment
        if (authorityCompression) {
          await recordGrowthEvent(service, organizationId, 'authority_granted').catch(() => {})
          // V7: Record authority magic shown (banner will check if already shown)
          const actionFamily = row.requested_action_family || 'unknown'
          try {
            await service
              .from('authority_magic_shown')
              .insert({
                organization_id: organizationId,
                action_family: actionFamily,
              })
          } catch {
            // Ignore if already exists
          }
          await recordGrowthEvent(service, organizationId, 'authority_magic_shown').catch(() => {})
        }
        if ((result.approval_type as string) === 'allow_operator') {
          await recordGrowthEvent(service, organizationId, 'authority_granted').catch(() => {})
        }

        return NextResponse.json({
          ok: true,
          redirect_url: null,
          authority_compression_applied: authorityCompression,
        })
      }
      case 'connect_provider': {
        // V11: After connect success, auto-retry original intent
        const { data: command } = await service
          .from('command_requests')
          .select('id, raw_text, subject_type, subject_fingerprint')
          .eq('organization_id', organizationId)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle()
        
        // V11: Auto-retry will be handled by frontend after redirect
        // Store retry context for frontend
        if (command) {
          await service
            .from('command_requests')
            .update({
              explanation: { ...((command as Record<string, unknown>).explanation as Record<string, unknown> || {}), retry_after_connect: true },
              updated_at: new Date().toISOString(),
            })
            .eq('id', (command as { id: string }).id)
        }
        
        const redirectUrl = '/app/settings/integrations'
        const deviceType = request.headers.get('x-device-type') ?? ''
        const isMobile = deviceType === 'mobile' || /mobile|android|iphone/i.test(deviceType)
        if (isMobile) {
          const code = crypto.randomUUID().replace(/-/g, '').slice(0, 12)
          const base = process.env.NEXT_PUBLIC_APP_URL || 'https://app.executionos.com'
          await service.from('operator_handoff_codes').insert({
            code,
            organization_id: organizationId,
            redirect_url: redirectUrl,
            expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
          })
          return NextResponse.json({
            ok: true,
            redirect_url: null,
            resume_url: `${base}/app/operator/resume?code=${code}`,
            handoff_code: code,
            message: 'Continue on paired device.',
          })
        }
        return NextResponse.json({ ok: true, redirect_url: redirectUrl })
      }
      case 'upgrade_required':
        // V5.2: Track upgrade clicked (prompt was shown when approval created)
        await recordGrowthEvent(service, organizationId, 'upgrade_clicked').catch(() => {})
        return NextResponse.json({ ok: true, redirect_url: '/app/settings/billing' })
      default:
        return NextResponse.json({ ok: true, redirect_url: null })
    }
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Approve failed'
    if (message.includes('Unauthorized') || message.includes('Not authorized')) {
      return NextResponse.json({ error: message }, { status: 403 })
    }
    return NextResponse.json({ error: 'Approve failed' }, { status: 500 })
  }
}
