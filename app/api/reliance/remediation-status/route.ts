/**
 * ECOSYSTEM CONVERSION LAYER - Remediation Status API. PHASE 3. Returns OperationalState.
 */

import { NextRequest } from 'next/server'
import { getRemediationStatus, createCorrectedAttestation } from '@/lib/ecosystem/remediation-flow'
import { respond, buildState, respondError } from '@/lib/protocol/respond'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

export async function GET(request: NextRequest) {
  try {
    const flowId = request.nextUrl.searchParams.get('flowId')

    if (!flowId) {
      return respondError('flowId required', 400)
    }

    const flow = await getRemediationStatus(flowId)

    if (!flow) {
      return respondError('Remediation flow not found', 404)
    }

    return respond(
      buildState({
        subject: { type: 'remediation_flow', fingerprint: flowId },
        state: flow.status,
        proof: {
          chain_proof: {
            flow: {
              id: flow.id,
              status: flow.status,
              contradictionReason: flow.contradictionReason,
              reversalSteps: flow.reversalSteps,
              correctedAttestationId: flow.correctedAttestationId,
              correctedAt: flow.correctedAt?.toISOString(),
            },
          },
        },
      })
    )
  } catch (error) {
    console.error('Failed to get remediation status:', error)
    return respondError(error instanceof Error ? error.message : 'Unknown error', 500)
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { flowId, correctedStatement, evidenceHashes } = body

    if (!flowId || !correctedStatement) {
      return respondError('flowId and correctedStatement required', 400)
    }

    const correctedAttestationId = await createCorrectedAttestation(
      flowId,
      correctedStatement,
      evidenceHashes
    )

    return respond(
      buildState({
        subject: { type: 'remediation_flow', fingerprint: flowId },
        state: 'corrected',
        proof: { chain_proof: { correctedAttestationId } },
      })
    )
  } catch (error) {
    console.error('Failed to create corrected attestation:', error)
    return respondError(error instanceof Error ? error.message : 'Unknown error', 500)
  }
}
