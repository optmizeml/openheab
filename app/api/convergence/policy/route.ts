/**
 * ECOSYSTEM CONVERGENCE LAYER — Convergence Policy Endpoint
 * GET /api/convergence/policy
 * Returns convergence policy for organization/system/workflow.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { computeConvergencePolicy } from '@/lib/convergence/convergence-engine'
import { collectConvergenceMetrics } from '@/lib/convergence/workflow-autopilot'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const searchParams = request.nextUrl.searchParams
    const organizationId = searchParams.get('organization_id')
    const externalSystem = searchParams.get('external_system')
    const workflowName = searchParams.get('workflow_name')

    if (!organizationId || !externalSystem || !workflowName) {
      return NextResponse.json(
        {
          error: 'Missing required parameters',
          required: ['organization_id', 'external_system', 'workflow_name'],
        },
        { status: 400 }
      )
    }

    // Collect metrics
    const metrics = await collectConvergenceMetrics({
      organizationId,
      externalSystem,
      workflowName,
    })

    // Compute policy
    const policy = computeConvergencePolicy({
      organizationId,
      externalSystem,
      workflowName,
      metrics,
    })

    return NextResponse.json(policy)
  } catch (e) {
    console.error('[Convergence Policy] Failed:', e)
    return NextResponse.json(
      {
        error: 'Convergence policy query failed',
        message: (e as Error).message,
      },
      { status: 500 }
    )
  }
}
