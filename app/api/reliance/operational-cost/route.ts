/**
 * DEPENDENCY PROPAGATION - Operational Cost (Fallback Cost) + NPE requirement headers
 */

import { NextRequest, NextResponse } from 'next/server'
import { calculateFallbackCost } from '@/lib/propagation/fallback-cost'
import { computeWorkflowRequirementState } from '@/lib/propagation/workflow-requirement-engine'
import { buildRequirementHeadersFromState, buildRequirementHeadersMinimal } from '@/lib/propagation/requirement-headers'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

export async function GET(request: NextRequest) {
  try {
    const systemName = request.nextUrl.searchParams.get('system')
    const workflowName = request.nextUrl.searchParams.get('workflow')
    const orgId = request.nextUrl.searchParams.get('org') ?? undefined

    if (!systemName || !workflowName) {
      return NextResponse.json(
        { success: false, error: 'system and workflow query params required' },
        { status: 400 }
      )
    }

    const [result, state] = await Promise.all([
      calculateFallbackCost(systemName, workflowName),
      computeWorkflowRequirementState({ system: systemName, workflowName, organizationId: orgId }),
    ])
    const headers = buildRequirementHeadersFromState(state)

    return NextResponse.json(
      {
        success: true,
        costPerRequestExtra: result.costPerRequestExtra,
        expectedManualHandlingMinutes: result.expectedManualHandlingMinutes,
        historicalDisputeProbability: result.historicalDisputeProbability,
        operationalDelayHours: result.operationalDelayHours,
        errorLikelihood: result.errorLikelihood,
        message: result.message,
        requirementState: state,
      },
      { headers }
    )
  } catch (error) {
    console.error('Operational cost failed:', error)
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500, headers: buildRequirementHeadersMinimal({ risk: 'high' }) }
    )
  }
}
