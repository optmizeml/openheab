/**
 * NPE — Economic pressure per workflow. Returns OperationalState.
 */

import { NextRequest, NextResponse } from 'next/server'
import { computeWorkflowPressure } from '@/lib/propagation/economic-pressure'
import { buildRequirementHeadersFromState, buildRequirementHeadersMinimal } from '@/lib/propagation/requirement-headers'
import { buildState, respondError } from '@/lib/protocol/respond'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

export async function GET(request: NextRequest) {
  try {
    const system = request.nextUrl.searchParams.get('system')
    const workflow = request.nextUrl.searchParams.get('workflow')
    const org = request.nextUrl.searchParams.get('org') ?? undefined

    if (!system || !workflow) {
      return respondError('system and workflow query params required', 400)
    }

    const result = await computeWorkflowPressure({ system, workflow, orgId: org })
    const headers = result.requirementState
      ? buildRequirementHeadersFromState(result.requirementState)
      : buildRequirementHeadersMinimal({ risk: 'medium' })

    const state = buildState({
      subject: { type: 'workflow_pressure', fingerprint: `${system}:${workflow}` },
      state: 'computed',
      proof: {
        chain_proof: {
          fallbackCostPerRequest: result.fallbackCostPerRequest,
          expectedDisputeCost: result.expectedDisputeCost,
          expectedDelayCost: result.expectedDelayCost,
          expectedManualMinutes: result.expectedManualMinutes,
          expectedLiabilityRisk: result.expectedLiabilityRisk,
          recommendation: result.recommendation,
          requirementState: result.requirementState,
        },
      },
    })
    return NextResponse.json(state, { headers })
  } catch (error) {
    console.error('Workflow pressure failed:', error)
    return respondError(error instanceof Error ? error.message : 'Unknown error', 500)
  }
}
