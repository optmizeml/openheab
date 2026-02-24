/**
 * EXECUTION DIAGNOSIS — Self-diagnosis endpoint
 * 
 * Execution Reliability Contract (ERC): Answers "Why didn't it execute?"
 * Returns prioritized blocking reasons with exact fix steps.
 * No secrets, no UUID dumps.
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireOrgMembership } from '@/lib/execution-connectors/auth-helpers'
import { createServiceClient } from '@/lib/supabase/service'
import { getSystemProtocolMode } from '@/lib/guardian/mode'
import { buildOperationalState } from '@/lib/standard/state-primitive'
import { getScopesForConnection, getScopesForDevice } from '@/lib/execution/scopes'
import { checkExecutionStatus } from '@/lib/execution/kill-switch'
import { checkBudgetExceeded } from '@/lib/execution/budgets'
import { shouldBlock } from '@/lib/execution/circuit-breaker'
import { explainExecutionWithCodes } from '@/lib/explanation'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

export interface DiagnosisReason {
  priority: number // Lower = higher priority
  reason: string
  fix: string
  category: 'guardian' | 'contract' | 'scopes' | 'budget' | 'kill_switch' | 'circuit_breaker' | 'auth' | 'runtime'
  nextRetryAt?: string
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: orgId } = await params
    const { userId } = await requireOrgMembership(orgId)

    const searchParams = request.nextUrl.searchParams
    const subjectType = searchParams.get('subject_type') || ''
    const subjectFingerprint = searchParams.get('subject_fingerprint') || ''

    if (!subjectType || !subjectFingerprint) {
      return NextResponse.json(
        { error: 'subject_type and subject_fingerprint required' },
        { status: 400 }
      )
    }

    const supabase = createServiceClient()
    const reasons: DiagnosisReason[] = []

    // 1. Guardian mode check
    const { mode: guardianMode } = await getSystemProtocolMode()
    if (guardianMode === 'halted' || guardianMode === 'unsafe') {
      reasons.push({
        priority: 1,
        reason: `Guardian mode is ${guardianMode}`,
        fix: guardianMode === 'halted' ? 'System is halted. Contact support.' : 'System is in unsafe mode. Contact support.',
        category: 'guardian',
      })
    } else if (guardianMode === 'degraded') {
      reasons.push({
        priority: 2,
        reason: 'Guardian mode is degraded',
        fix: 'Only non-destructive actions are allowed. System will auto-recover.',
        category: 'guardian',
      })
    }

    // 2. Contract gates (assumed/must_rely/irreversible)
    const operational = await buildOperationalState({
      organizationId: orgId,
      subjectType,
      subjectFingerprint,
    })

    if (operational) {
      if (operational.assumed === true) {
        reasons.push({
          priority: 1,
          reason: 'Subject state is assumed (not verified)',
          fix: 'Cannot execute on assumed state. Verify subject state first.',
          category: 'contract',
        })
      }
      if (operational.reliance === 'must_rely') {
        reasons.push({
          priority: 1,
          reason: 'Subject requires must_rely (external dependency)',
          fix: 'Cannot execute when reliance is must_rely. Resolve dependency first.',
          category: 'contract',
        })
      }
      if (operational.finality === 'irreversible') {
        reasons.push({
          priority: 1,
          reason: 'Subject state is irreversible',
          fix: 'Cannot execute on irreversible state. This is a read-only subject.',
          category: 'contract',
        })
      }
    }

    // 3. Kill switch check
    const executionStatus = await checkExecutionStatus(supabase, orgId)
    if (!executionStatus.allowed) {
      reasons.push({
        priority: 1,
        reason: `Execution disabled: ${executionStatus.reasonCode || 'EXECUTION_DISABLED'}`,
        fix: 'Kill switch is active. Admin must disable kill switch to resume execution.',
        category: 'kill_switch',
      })
    }

    // 4. Scopes check
    const { data: devices } = await supabase
      .from('sidecar_device_registrations')
      .select('device_id')
      .eq('organization_id', orgId)
      .is('revoked_at', null)
      .limit(1)

    const deviceId = devices?.[0]?.device_id || null
    const deviceScopes = deviceId ? await getScopesForDevice(supabase, orgId, deviceId, false) : []

    const { data: connections } = await supabase
      .from('org_connections')
      .select('id, provider')
      .eq('organization_id', orgId)
      .eq('status', 'active')
      .limit(10)

    const connectionScopes = connections?.length
      ? await Promise.all(connections.map((c) => getScopesForConnection(supabase, c.id)))
      : []

    const allScopes = [...deviceScopes, ...connectionScopes.flat()]

    if (allScopes.length === 0) {
      reasons.push({
        priority: 3,
        reason: 'No scopes configured',
        fix: 'Connect a provider or enable device scopes in settings.',
        category: 'scopes',
      })
    }

    // 5. Budget check
    const budgetCheck = await checkBudgetExceeded(supabase, orgId, 'sidecar_runs_per_hour')
    if (budgetCheck.exceeded) {
      reasons.push({
        priority: 4,
        reason: `Budget exceeded: ${budgetCheck.current}/${budgetCheck.limit} runs per hour`,
        fix: 'Wait for budget window to reset or upgrade plan.',
        category: 'budget',
        nextRetryAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(), // 1 hour
      })
    }

    // 6. Circuit breaker check (per provider)
    if (connections) {
      for (const conn of connections) {
        const breakerStatus = await shouldBlock(supabase, orgId, conn.provider)
        if (breakerStatus.blocked) {
          reasons.push({
            priority: 5,
            reason: `Provider ${conn.provider} temporarily unavailable (${breakerStatus.failureCount5m} failures)`,
            fix: `Wait for retry. Provider will be retried automatically.`,
            category: 'circuit_breaker',
            nextRetryAt: breakerStatus.nextRetryAt,
          })
        }
      }
    }

    // 7. Auth/device check
    if (!deviceId) {
      reasons.push({
        priority: 6,
        reason: 'No active device registered',
        fix: 'Pair a device (extension or runtime node) to enable execution.',
        category: 'auth',
      })
    } else {
      const { data: device } = await supabase
        .from('sidecar_device_registrations')
        .select('last_seen_at, revoked_at')
        .eq('organization_id', orgId)
        .eq('device_id', deviceId)
        .single()

      if (device?.revoked_at) {
        reasons.push({
          priority: 6,
          reason: 'Device was revoked',
          fix: 'Re-pair your device to continue execution.',
          category: 'auth',
        })
      } else if (device?.last_seen_at) {
        const lastSeen = new Date(device.last_seen_at)
        const ageMinutes = (Date.now() - lastSeen.getTime()) / (60 * 1000)
        if (ageMinutes > 60) {
          reasons.push({
            priority: 7,
            reason: `Device last seen ${Math.round(ageMinutes)} minutes ago`,
            fix: 'Device may be offline. Ensure extension/runtime is running.',
            category: 'auth',
          })
        }
      }
    }

    // 8. Runtime queue capacity (if runtime node)
    const { data: runtimeDevices } = await supabase
      .from('sidecar_device_registrations')
      .select('device_id, last_seen_at')
      .eq('organization_id', orgId)
      .eq('is_runtime', true)
      .is('revoked_at', null)
      .limit(1)

    if (runtimeDevices?.length) {
      // Note: Runtime queue stats would come from runtime node /metrics endpoint
      // For now, we just check if device is active
      const runtimeDevice = runtimeDevices[0]
      if (runtimeDevice.last_seen_at) {
        const lastSeen = new Date(runtimeDevice.last_seen_at)
        const ageMinutes = (Date.now() - lastSeen.getTime()) / (60 * 1000)
        if (ageMinutes > 5) {
          reasons.push({
            priority: 8,
            reason: `Runtime node last heartbeat ${Math.round(ageMinutes)} minutes ago`,
            fix: 'Ensure runtime node is running and can reach the server.',
            category: 'runtime',
          })
        }
      }
    }

    // 9. Recent feed events and run status
    const { data: recentFeedEvents } = await supabase
      .from('execution_feed_events')
      .select('id, status, human_summary, created_at')
      .eq('organization_id', orgId)
      .eq('subject_type', subjectType)
      .eq('subject_fingerprint', subjectFingerprint)
      .order('created_at', { ascending: false })
      .limit(10)

    const { data: recentRuns } = await supabase
      .from('execution_runs')
      .select('id, status, plane, last_error_code, finished_at')
      .eq('org_id', orgId)
      .order('started_at', { ascending: false })
      .limit(5)

    // Sort reasons by priority; return top 3 only (no secrets/tokens/org IDs in reason or fix)
    reasons.sort((a, b) => a.priority - b.priority)
    const topReasons = reasons.slice(0, 3)

    // Generate explanation for current state
    const primaryReason = topReasons[0]
    const decisionCode = primaryReason
      ? primaryReason.category === 'guardian' ? 'blocked_guardian'
      : primaryReason.category === 'contract' ? 'skipped_by_contract'
      : primaryReason.category === 'scopes' ? 'blocked_by_scope'
      : primaryReason.category === 'budget' ? 'blocked_budget'
      : primaryReason.category === 'kill_switch' ? 'blocked_guardian'
      : primaryReason.category === 'circuit_breaker' ? 'blocked_circuit_open'
      : 'no_plan'
      : 'no_plan'

    const explanation = explainExecutionWithCodes({
      decisionCode,
      reasonCode: primaryReason?.reason || null,
      operationalState: operational || null,
      manualLoginRequired: primaryReason?.category === 'auth',
    })

    const actionRequired = topReasons.length > 0
    return NextResponse.json({
      subjectType,
      subjectFingerprint,
      guardianMode,
      summary: actionRequired ? 'Action required.' : 'No action required.',
      blockingReasons: topReasons,
      explanation,
      recentFeedEvents: recentFeedEvents?.map((e) => ({
        status: e.status,
        summary: e.human_summary,
        createdAt: e.created_at,
      })) || [],
      recentRuns: recentRuns?.map((r) => ({
        status: r.status,
        plane: r.plane,
        errorCode: r.last_error_code,
        finishedAt: r.finished_at,
      })) || [],
    })
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Diagnosis failed'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
