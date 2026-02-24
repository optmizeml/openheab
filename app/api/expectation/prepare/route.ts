/**
 * OPERATIONAL EXPECTATION ENGINE — Preparation Endpoint
 * POST /api/expectation/prepare
 * External systems record preparation actions before expected state realizes.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { recordPreparationEvent } from '@/lib/expectation/preparation'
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
      expected_state_id: expectedStateId,
      organization_id: organizationId,
      external_system: externalSystem,
      preparation_action: preparationAction,
      preparation_state: preparationState,
    } = body

    if (!expectedStateId || !organizationId || !externalSystem || !preparationAction) {
      return NextResponse.json(
        {
          error: 'Missing required fields',
          required: ['expected_state_id', 'organization_id', 'external_system', 'preparation_action'],
        },
        { status: 400 }
      )
    }

    const result = await recordPreparationEvent({
      expectedStateId,
      organizationId,
      externalSystem,
      preparationAction,
      preparationState: preparationState ?? {},
    })

    if (!result.success) {
      return NextResponse.json(
        { error: result.error || 'Preparation recording failed' },
        { status: 400 }
      )
    }

    return NextResponse.json({
      success: true,
      message: 'Preparation event recorded. Will be settlement-backed if prediction realizes.',
    })
  } catch (e) {
    console.error('[Expectation Prepare] Failed:', e)
    return NextResponse.json(
      { error: 'Preparation recording failed', message: (e as Error).message },
      { status: 500 }
    )
  }
}
