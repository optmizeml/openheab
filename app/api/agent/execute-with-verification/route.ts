/**
 * ExecutionOS V4 — Agent verification. Resolve contract, validate authority, return approval_id or execution_token.
 * No secrets. No org IDs in response. Execution only via routeExecutionPlan.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { requireAuth } from '@/lib/execution-connectors/auth-helpers'
import { getOrganizationId } from '@/lib/execution-connectors/auth-helpers'
import { listContractsForOrg } from '@/lib/contracts/contracts-engine'
import { computeSubjectHash } from '@/lib/coordination/subject-hash'
import { buildOperationalState } from '@/lib/standard/state-primitive'
import { computeExecutionPlan } from '@/lib/execution/plan/plan-engine'
import { getSystemProtocolMode } from '@/lib/guardian/mode'
import { createApprovalRequest } from '@/lib/operator/approvals'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  try {
    const { userId } = await requireAuth()
    const supabase = await createClient()
    const service = createServiceClient()
    const organizationId = await getOrganizationId(new URL(request.url).searchParams, userId)
    if (!organizationId) {
      return NextResponse.json({ error: 'No organization' }, { status: 403 })
    }

    const body = await request.json().catch(() => ({}))
    const subject_type = String(body.subject_type ?? '').slice(0, 128)
    const subject_fingerprint = String(body.subject_fingerprint ?? '').slice(0, 512)
    const proposed_action = String(body.proposed_action ?? '').slice(0, 256)
    const _agent_id = body.agent_id != null ? String(body.agent_id).slice(0, 128) : null

    if (!subject_type || !subject_fingerprint || !proposed_action) {
      return NextResponse.json({ error: 'Missing subject_type, subject_fingerprint, or proposed_action' }, { status: 400 })
    }

    const subjectHash = computeSubjectHash(subject_type, subject_fingerprint)
    const contracts = await listContractsForOrg(service, organizationId)
    const contract = contracts.find((c) => c.scope_type === 'subject' && c.scope_hash === subjectHash)
    if (!contract) {
      return NextResponse.json({ approval_required: true, approval_id: null }, { status: 200 })
    }

    const { mode: guardianMode } = await getSystemProtocolMode()
    if (guardianMode === 'halted' || guardianMode === 'unsafe') {
      return NextResponse.json({ approval_required: true, approval_id: null }, { status: 200 })
    }

    let operational: Awaited<ReturnType<typeof buildOperationalState>> | null = null
    try {
      operational = await buildOperationalState({
        organizationId,
        subjectType: subject_type,
        subjectFingerprint: subject_fingerprint,
      })
    } catch {
      return NextResponse.json({ approval_required: true, approval_id: null }, { status: 200 })
    }

    if (!operational) {
      return NextResponse.json({ approval_required: true, approval_id: null }, { status: 200 })
    }

    const plan = await computeExecutionPlan({
      operational,
      guardianMode,
      organizationId,
      desiredEffect: { actionKey: proposed_action },
    })

    if (plan.plane === 'none' || plan.manualLoginRequired) {
      const { id: approval_id } = await createApprovalRequest(service, {
        organization_id: organizationId,
        subject_type,
        subject_fingerprint,
        subject_hash: subjectHash,
        approval_type: 'confirm_once',
        requested_action_family: 'agent_execute',
        reason_code: 'agent_verification',
        reason_statement: 'Approval required.',
        explanation: { what: 'Agent execution requires approval.', responsibility: 'User' },
      })
      return NextResponse.json({ approval_required: true, approval_id })
    }

    const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString()
    const { data: tokenRow } = await service
      .from('agent_execution_tokens')
      .insert({
        organization_id: organizationId,
        subject_type,
        subject_fingerprint,
        proposed_action_key: proposed_action,
        expires_at: expiresAt,
      })
      .select('id')
      .single()

    const execution_token = (tokenRow as { id: string } | null)?.id ?? null
    if (!execution_token) {
      return NextResponse.json({ approval_required: true, approval_id: null }, { status: 200 })
    }
    return NextResponse.json({ approval_required: false, execution_token })
  } catch (e) {
    if ((e as Error).message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    return NextResponse.json({ error: 'Verification failed' }, { status: 500 })
  }
}
