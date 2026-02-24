/**
 * ORIGINATION CONTROL LAYER — Validate Origination Requirement
 * POST /api/origination/validate
 * Validates that multi-party actions have execution_event_id.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { validateOriginationRequirement } from '@/lib/origination/canonical-enforcement'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EVIDENCE_INFRA' as const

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
      organization_id: organizationId,
      external_system: externalSystem,
      action_type: actionType,
      subject_type: subjectType,
      subject_fingerprint: subjectFingerprint,
      execution_event_id: executionEventId,
      local_record_id: localRecordId,
    } = body

    if (!organizationId || !externalSystem || !actionType || !subjectType || !subjectFingerprint || !localRecordId) {
      return NextResponse.json(
        {
          error: 'Missing required fields',
          required: ['organization_id', 'external_system', 'action_type', 'subject_type', 'subject_fingerprint', 'local_record_id'],
        },
        { status: 400 }
      )
    }

    const validation = await validateOriginationRequirement({
      organizationId,
      externalSystem,
      actionType: actionType as any,
      subjectType,
      subjectFingerprint,
      executionEventId: executionEventId ?? null,
      localRecordId,
    })

    return NextResponse.json({
      valid: validation.valid,
      canonical: validation.canonical,
      reason: validation.reason,
      // SECTION 4: Canonical enforcement header
      canonical_header: validation.canonical ? 'true' : 'false',
    })
  } catch (e) {
    console.error('[Origination] Validate failed:', e)
    return NextResponse.json(
      { error: 'Origination validation failed', message: (e as Error).message },
      { status: 500 }
    )
  }
}
