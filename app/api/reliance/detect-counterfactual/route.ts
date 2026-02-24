/**
 * RELIANCE MANDATE LAYER — Counterfactual Execution Detection
 * POST /api/reliance/detect-counterfactual
 * External systems report actions they performed.
 * If action was performed after must_rely event, create violation.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { detectCounterfactualExecution, getRelianceLevel } from '@/lib/reliance/reliance-engine'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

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
      workflow_name: workflowName,
      action_performed: actionPerformed,
    } = body

    if (!executionEventId || !organizationId || !externalSystem || !workflowName || !actionPerformed) {
      return NextResponse.json(
        {
          error: 'Missing required fields',
          required: ['execution_event_id', 'organization_id', 'external_system', 'workflow_name', 'action_performed'],
        },
        { status: 400 }
      )
    }

    // Get reliance level for event
    const relianceLevel = await getRelianceLevel(executionEventId)
    if (!relianceLevel) {
      return NextResponse.json({ error: 'Execution event not found' }, { status: 404 })
    }

    // Detect counterfactual execution
    await detectCounterfactualExecution({
      organizationId,
      externalSystem,
      workflowName,
      executionEventId,
      actionPerformed,
      relianceLevel,
    })

    return NextResponse.json({
      detected: true,
      reliance_level: relianceLevel,
      message: relianceLevel === 'must_rely' ? 'Counterfactual execution violation recorded' : 'No violation (reliance level allows verification)',
    })
  } catch (e) {
    console.error('[Reliance] Detect counterfactual failed:', e)
    return NextResponse.json(
      { error: 'Counterfactual detection failed', message: (e as Error).message },
      { status: 500 }
    )
  }
}
