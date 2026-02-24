/**
 * EXECUTION SIMULATION — Returns plan without enqueuing (INTERNAL_UI)
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getSystemProtocolMode } from '@/lib/guardian/mode'
import { buildOperationalState } from '@/lib/standard/state-primitive'
import { getScopesForConnection, getScopesForDevice, isPlaneAllowedByScopes, type ExecutionPlane as ScopePlane } from '@/lib/execution/scopes'
import { computeExecutionPlan } from '@/lib/execution/plan/plan-engine'
import { computePlanHash } from '@/lib/execution/plan-hash'
import { checkExecutionStatus } from '@/lib/execution/kill-switch'
import { getMaxBehaviorModeForOrg } from '@/lib/network/behavior-modes'
import type { ExecutionPlane } from '@/lib/execution/plan/plan-engine'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: organizationId } = await params
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Check org membership
    const { data: member } = await supabase
      .from('organization_members')
      .select('role')
      .eq('organization_id', organizationId)
      .eq('user_id', user.id)
      .maybeSingle()

    if (!member) {
      return NextResponse.json({ error: 'Not a member' }, { status: 403 })
    }

    const body = await request.json().catch(() => ({}))
    const { subjectType, subjectFingerprint, desiredState, state } = body as {
      subjectType?: string
      subjectFingerprint?: string
      desiredState?: string
      state?: Record<string, unknown>
    }

    if (!subjectType || !subjectFingerprint) {
      return NextResponse.json({ error: 'subjectType and subjectFingerprint required' }, { status: 400 })
    }

    // Check kill switch
    const executionStatus = await checkExecutionStatus(supabase, organizationId)
    if (!executionStatus.allowed) {
      return NextResponse.json({
        error: 'Execution disabled',
        reasonCode: executionStatus.reasonCode,
      })
    }

    // Build operational state (from DB or synthetic for simulation)
    let operational = await buildOperationalState({
      organizationId,
      subjectType,
      subjectFingerprint,
    })
    if (!operational) {
      const stateStr = typeof (state || desiredState) === 'string' ? (state || desiredState) as string : 'completed'
      operational = {
        subject: { type: subjectType, fingerprint: subjectFingerprint },
        state: stateStr,
        finality: 'soft',
        assumed: false,
        reliance: 'advisory',
        authority_stage: 'advisory',
        effective_at: new Date().toISOString(),
        proof: {},
        canonical: false,
        truth_source: 'synthetic',
      }
    }

    // Get guardian mode
    const { mode: guardianMode } = await getSystemProtocolMode()

    // Get scopes
    const deviceScopes = await getScopesForDevice(supabase, organizationId, 'simulation', false)
    const { data: connRow } = await supabase
      .from('org_connections')
      .select('id')
      .eq('organization_id', organizationId)
      .eq('status', 'active')
      .limit(1)
      .maybeSingle()
    const connectionId = (connRow as { id: string } | null)?.id ?? null
    const connectionScopes = connectionId ? await getScopesForConnection(supabase, connectionId) : []
    const scopeBindings = [...deviceScopes, ...connectionScopes]

    const PLANES: ScopePlane[] = ['connectors', 'sidecar', 'runtime_node']
    const scopeAllowedPlanes: ExecutionPlane[] = PLANES.filter((p) => isPlaneAllowedByScopes(p, scopeBindings))

    const behaviorMode = await getMaxBehaviorModeForOrg(supabase, organizationId)
    const runtimeNodeAvailable = false // Simulation doesn't check runtime

    // Compute plan (same logic as execute, but no routing)
    const plan = computeExecutionPlan({
      operational,
      guardianMode,
      organizationId,
      connectionId: connectionId ?? undefined,
      deviceId: 'simulation',
      runtimeNodeAvailable,
      scopeAllowedPlanes,
      intentExistsForSubject: true,
      behaviorMode: behaviorMode ?? 'verify',
      diffResult: {
        status: 'drift',
        repairAllowed: true,
        recommendedRepairPlane: scopeAllowedPlanes.includes('connectors') ? 'cloud' : 'browser',
        reason: 'simulation',
      },
    })

    // Compute plan hash
    const planHash = computePlanHash({
      subjectType,
      subjectFingerprint,
      desiredState: desiredState || operational.state || null,
      scopes: {
        allowedActionKeys: scopeBindings.flatMap((s) => s.allowedActionKeys).filter(Boolean),
        allowedPlanes: scopeAllowedPlanes,
      },
      guardianMode,
    })

    return NextResponse.json({
      plan,
      planHash,
      scopeAllowedPlanes,
      guardianMode,
      behaviorMode: behaviorMode ?? 'verify',
    })
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Internal error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
