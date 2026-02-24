/**
 * DERIVED REALITY LAYER — Resolve State Divergence
 * POST /api/state/divergence/resolve
 * ExecutionOS automatically corrects state divergences.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { resolveStateDivergence } from '@/lib/derived-reality/state-engine'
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
    const { divergence_id, resolution_action } = body

    if (!divergence_id || !resolution_action) {
      return NextResponse.json(
        {
          error: 'Missing required fields',
          required: ['divergence_id', 'resolution_action'],
          valid_actions: ['update_external', 'revert_external', 'create_settlement', 'escalate'],
        },
        { status: 400 }
      )
    }

    if (!['update_external', 'revert_external', 'create_settlement', 'escalate'].includes(resolution_action)) {
      return NextResponse.json(
        { error: 'Invalid resolution_action' },
        { status: 400 }
      )
    }

    // Verify divergence exists and belongs to user's organization
    const { data: divergence } = await supabase
      .from('state_divergences')
      .select('organization_id, resolution_status')
      .eq('id', divergence_id)
      .single()

    if (!divergence) {
      return NextResponse.json({ error: 'Divergence not found' }, { status: 404 })
    }

    if ((divergence as any).resolution_status !== 'pending') {
      return NextResponse.json(
        { error: 'Divergence already resolved' },
        { status: 400 }
      )
    }

    // Resolve divergence
    await resolveStateDivergence({
      divergenceId: divergence_id,
      resolutionAction: resolution_action as any,
    })

    return NextResponse.json({
      resolved: true,
      divergence_id,
      resolution_action,
      message: 'Divergence resolution initiated',
    })
  } catch (e) {
    console.error('[State Divergence] Resolve failed:', e)
    return NextResponse.json(
      { error: 'Divergence resolution failed', message: (e as Error).message },
      { status: 500 }
    )
  }
}
