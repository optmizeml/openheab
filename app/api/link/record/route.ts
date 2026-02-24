/**
 * INSTITUTIONAL ANCHOR LAYER — Record Linking
 * POST /api/link/record
 * External systems link their local records to ExecutionOS events.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { linkExternalRecord } from '@/lib/anchor/event-identity'
import { isCanonicalState } from '@/lib/origination/canonical-enforcement'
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
      execution_event_id: executionEventId,
      organization_id: organizationId,
      external_system: externalSystem,
      local_record_id: localRecordId,
      record_type: recordType,
    } = body

    if (!executionEventId || !organizationId || !externalSystem || !localRecordId || !recordType) {
      return NextResponse.json(
        {
          error: 'Missing required fields',
          required: ['execution_event_id', 'organization_id', 'external_system', 'local_record_id', 'record_type'],
        },
        { status: 400 }
      )
    }

    // Verify execution event exists
    const { data: event } = await supabase
      .from('execution_events')
      .select('execution_event_id')
      .eq('execution_event_id', executionEventId)
      .single()

    if (!event) {
      return NextResponse.json({ error: 'Execution event not found' }, { status: 404 })
    }

    // Verify event finality for canonical status
    const { data: eventData } = await supabase
      .from('execution_events')
      .select('finality_level')
      .eq('execution_event_id', executionEventId)
      .single()
    
    const finality = (eventData as any)?.finality_level ?? 'soft'
    const canonical = isCanonicalState({
      executionEventId,
      finalityLevel: finality,
    })
    
    // Link record with canonical status (function will set canonical flag)
    await linkExternalRecord({
      executionEventId,
      organizationId,
      externalSystem,
      localRecordId,
      recordType,
      canonical, // SECTION 3: External system contract
    })

    return NextResponse.json({
      linked: true,
      execution_event_id: executionEventId,
      local_record_id: localRecordId,
      canonical, // SECTION 3: External system contract
      message: canonical ? 'Record linked and canonicalized' : 'Record linked (non-canonical)',
    })
  } catch (e) {
    console.error('[Link Record] Failed:', e)
    return NextResponse.json(
      { error: 'Record linking failed', message: (e as Error).message },
      { status: 500 }
    )
  }
}
