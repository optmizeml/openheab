/**
 * DEPENDENCY PROPAGATION - Get Workflow Requirements (NPE). Returns OperationalState.
 */

import { NextRequest, NextResponse } from 'next/server'
import { getWorkflowRequirementsBySlug } from '@/lib/propagation/verified-workflow'
import { computeWorkflowRequirementState } from '@/lib/propagation/workflow-requirement-engine'
import { buildRequirementHeadersFromState, buildRequirementHeadersMinimal } from '@/lib/propagation/requirement-headers'
import { buildState, respondError } from '@/lib/protocol/respond'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ workflow: string }> }
) {
  try {
    const { workflow: workflowParam } = await params
    const workflowSlug = decodeURIComponent(workflowParam)
    const [system, workflowName] = workflowSlug.includes('/')
      ? workflowSlug.split('/')
      : [workflowSlug, 'default']
    const orgId = request.nextUrl.searchParams.get('org') ?? undefined

    const workflow = await getWorkflowRequirementsBySlug(workflowSlug)
    const requirementState = await computeWorkflowRequirementState({
      system,
      workflowName,
      organizationId: orgId,
    })
    const headers = buildRequirementHeadersFromState(requirementState)

    if (!workflow) {
      const state = buildState({
        subject: { type: 'workflow_requirements', fingerprint: workflowSlug },
        state: 'none',
        proof: { chain_proof: { workflow: null, required: false, requirementState } },
      })
      return NextResponse.json(state, { headers })
    }

    const state = buildState({
      subject: { type: 'workflow_requirements', fingerprint: workflowSlug },
      state: 'available',
      proof: {
        chain_proof: {
          workflow: {
            systemName: workflow.systemName,
            workflowName: workflow.workflowName,
            requiredAttestationTypes: workflow.requiredAttestationTypes,
            minimumTrustTier: workflow.minimumTrustTier,
            behaviorWithoutVerification: workflow.behaviorWithoutVerification,
            industryMode: workflow.industryMode,
          },
          requirementState,
        },
      },
    })
    return NextResponse.json(state, { headers })
  } catch (error) {
    console.error('Get workflow requirements failed:', error)
    return respondError(error instanceof Error ? error.message : 'Unknown error', 500)
  }
}
