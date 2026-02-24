/**
 * ExecutionOS V4 — Execute with token from execute-with-verification. Only path: routeExecutionPlan.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { requireAuth } from '@/lib/execution-connectors/auth-helpers'
import { buildOperationalState } from '@/lib/standard/state-primitive'
import { computeExecutionPlan } from '@/lib/execution/plan/plan-engine'
import { safeExecute } from '@/lib/execution/safe-execute'
import { getSystemProtocolMode } from '@/lib/guardian/mode'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  try {
    await requireAuth()
    const service = createServiceClient()
    const body = await request.json().catch(() => ({}))
    const execution_token = typeof body.execution_token === 'string' ? body.execution_token.slice(0, 64) : null
    if (!execution_token) {
      return NextResponse.json({ error: 'Missing execution_token' }, { status: 400 })
    }

    const { data: row } = await service
      .from('agent_execution_tokens')
      .select('organization_id, subject_type, subject_fingerprint, proposed_action_key, expires_at')
      .eq('id', execution_token)
      .maybeSingle()

    if (!row) {
      return NextResponse.json({ error: 'Invalid token' }, { status: 403 })
    }
    const r = row as { organization_id: string; subject_type: string; subject_fingerprint: string; proposed_action_key: string; expires_at: string }
    if (new Date(r.expires_at) < new Date()) {
      await service.from('agent_execution_tokens').delete().eq('id', execution_token)
      return NextResponse.json({ error: 'Token expired' }, { status: 403 })
    }

    const { mode: guardianMode } = await getSystemProtocolMode()
    if (guardianMode === 'halted' || guardianMode === 'unsafe') {
      return NextResponse.json({ executed: false, reason: 'guardian' })
    }

    let operational: Awaited<ReturnType<typeof buildOperationalState>> | null = null
    try {
      operational = await buildOperationalState({
        organizationId: r.organization_id,
        subjectType: r.subject_type,
        subjectFingerprint: r.subject_fingerprint,
      })
    } catch {
      return NextResponse.json({ executed: false, reason: 'state_unavailable' })
    }

    if (!operational) {
      return NextResponse.json({ executed: false, reason: 'state_unavailable' })
    }

    const plan = await computeExecutionPlan({
      operational,
      guardianMode,
      organizationId: r.organization_id,
      desiredEffect: { actionKey: r.proposed_action_key },
    })

    const result = await safeExecute({
      organizationId: r.organization_id,
      subjectType: r.subject_type,
      subjectFingerprint: r.subject_fingerprint,
      plan,
    }, { supabase: service, circuitKey: `${r.organization_id}:${r.subject_type}` })

    await service.from('agent_execution_tokens').delete().eq('id', execution_token)

    return NextResponse.json({
      executed: result.routed,
      plane: result.plane,
      manual_login_required: result.manualLoginRequired,
    })
  } catch (e) {
    if ((e as Error).message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    return NextResponse.json({ error: 'Execution failed' }, { status: 500 })
  }
}
