/**
 * VNEL — Delegation endpoint: external system sends intent; ExecutionOS becomes executor of record.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { checkProtocolGuardian } from '@/lib/guardian/middleware'
import { checkProtocolGovernance } from '@/lib/governance/enforcement'
import { processDelegateExecute } from '@/lib/vnel/delegation-service'
import { buildLiabilityHeaders } from '@/lib/licl/liability-headers'
import { buildDDLHeaders } from '@/lib/ddl/behavior-headers'
import { hashIdempotencyKey, checkIdempotency, storeIdempotencyKey } from '@/lib/invariants/idempotency'
import type { SubjectType, IntendedAction } from '@/lib/authority/types'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

const VALID_SUBJECT_TYPES: SubjectType[] = [
  'invoice',
  'subscription',
  'refund',
  'contract',
  'account_status',
  'service_access',
]
const VALID_ACTIONS: IntendedAction[] = [
  'pay',
  'renew',
  'grant_access',
  'close_ticket',
  'cancel',
  'refund',
  'approve',
]

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const {
      external_system: externalSystem,
      workflow_name: workflowName,
      subject_type: subjectType,
      subject_fingerprint: subjectFingerprint,
      intended_action: intendedAction,
      metadata,
      organization_id: organizationId,
    } = body

    // SECTION 3: Idempotency — check Idempotency-Key header or generate deterministic hash
    const idempotencyKeyHeader = request.headers.get('Idempotency-Key')
    const idempotencyKeyHash = idempotencyKeyHeader
      ? await import('crypto').then((m) => m.createHash('sha256').update(idempotencyKeyHeader).digest('hex'))
      : hashIdempotencyKey({
          organizationId,
          endpoint: 'delegate-execute',
          subjectType,
          subjectFingerprint,
          intendedAction,
          externalSystem,
          workflowName,
          metadata,
        })

    // Check for existing response
    const cached = await checkIdempotency({
      keyHash: idempotencyKeyHash,
      organizationId,
      endpoint: 'delegate-execute',
    })
    if (cached.exists && cached.responseBody && cached.responseStatus !== undefined) {
      return NextResponse.json(cached.responseBody, { status: cached.responseStatus })
    }

    if (
      !externalSystem ||
      !workflowName ||
      !subjectType ||
      !subjectFingerprint ||
      !intendedAction ||
      !VALID_SUBJECT_TYPES.includes(subjectType) ||
      !VALID_ACTIONS.includes(intendedAction)
    ) {
      return NextResponse.json(
        {
          error: 'Invalid input',
          required: {
            external_system: 'string',
            workflow_name: 'string',
            subject_type: VALID_SUBJECT_TYPES,
            subject_fingerprint: 'string',
            intended_action: VALID_ACTIONS,
          },
        },
        { status: 400 }
      )
    }

    const result = await processDelegateExecute({
      external_system: externalSystem,
      workflow_name: workflowName,
      subject_type: subjectType,
      subject_fingerprint: subjectFingerprint,
      intended_action: intendedAction,
      metadata,
      organization_id: organizationId,
    })

    const liabilityHeaders = buildLiabilityHeaders({ liability: 'not_covered', coverageAmount: 0, policyVersion: '' })
    const ddlHeaders = buildDDLHeaders({ present: true, preferred: true, settlementFinality: 'soft' })

    let responseBody: Record<string, unknown>
    let responseStatus = 200

    if ('accepted' in result && result.accepted) {
      // Enqueue operation into execution engine (async); ExecutionOS owns completion.
      const { enqueueDelegatedOperation } = await import('@/lib/vnel/delegation-runner')
      enqueueDelegatedOperation(result.tracking_id).catch((e) =>
        console.error('[VNEL] enqueueDelegatedOperation failed', e)
      )
      responseBody = { accepted: true, tracking_id: result.tracking_id, fast_path_allowed: false }
    } else if ('pending' in result && result.pending) {
      responseBody = { pending: true, fast_path_allowed: false }
    } else {
      responseBody = {
        denied: true,
        reason_code: (result as { denied: true; reason_code?: string }).reason_code,
        fast_path_allowed: false,
      }
      responseStatus = 403
    }

    // Store idempotency key
    await storeIdempotencyKey({
      keyHash: idempotencyKeyHash,
      organizationId,
      endpoint: 'delegate-execute',
      responseBody,
      responseStatus,
      ttlMinutes: 10, // Longer TTL for delegation (execution may take time)
    })

    return NextResponse.json(responseBody, {
      status: responseStatus,
      headers: { ...liabilityHeaders, ...ddlHeaders },
    })
  } catch (e) {
    console.error('[VNEL] delegate/execute failed', e)
    return NextResponse.json(
      { error: 'Delegation failed', message: (e as Error).message },
      { status: 500 }
    )
  }
}
