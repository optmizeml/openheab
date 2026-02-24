/**
 * DEPENDENCY PROPAGATION - Register Verified Workflow. PHASE 1. Returns OperationalState.
 */

import { NextRequest } from 'next/server'
import { registerWorkflow } from '@/lib/propagation/verified-workflow'
import { respond, buildState, respondError } from '@/lib/protocol/respond'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const {
      system,
      workflowName,
      requiredAttestationTypes,
      minimumTrustTier,
      behaviorWithoutVerification,
      industryMode,
    } = body

    if (!system || !workflowName || !Array.isArray(requiredAttestationTypes)) {
      return respondError('system, workflowName, and requiredAttestationTypes required', 400)
    }

    const workflow = await registerWorkflow({
      system,
      workflowName,
      requiredAttestationTypes,
      minimumTrustTier,
      behaviorWithoutVerification,
      industryMode,
    })

    return respond(
      buildState({
        subject: { type: 'workflow', fingerprint: `${system}:${workflowName}` },
        state: 'registered',
        proof: { chain_proof: { workflow } },
      })
    )
  } catch (error) {
    console.error('Register workflow failed:', error)
    return respondError(error instanceof Error ? error.message : 'Unknown error', 500)
  }
}
