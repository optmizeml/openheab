/**
 * ECOSYSTEM CONVERSION LAYER - Auto-Processing API. PHASE 5. Returns OperationalState.
 */

import { NextRequest } from 'next/server'
import { canAutoProcess } from '@/lib/ecosystem/auto-processing'
import { getResponseCodeDetails } from '@/lib/ecosystem/response-codes'
import { respond, buildState, respondError } from '@/lib/protocol/respond'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { organizationId, attestationId } = body

    if (!organizationId || !attestationId) {
      return respondError('organizationId and attestationId required', 400)
    }

    const decision = await canAutoProcess(organizationId, attestationId)
    const codeDetails = getResponseCodeDetails(decision.responseCode as any)

    return respond(
      buildState({
        subject: { type: 'auto_process', fingerprint: attestationId },
        state: decision.canAutoProcess ? 'auto_allowed' : 'manual_required',
        proof: {
          chain_proof: {
            canAutoProcess: decision.canAutoProcess,
            skipManualReview: decision.skipManualReview,
            skipConfirmationEmails: decision.skipConfirmationEmails,
            skipHumanApprovalQueue: decision.skipHumanApprovalQueue,
            reason: decision.reason,
            responseCode: decision.responseCode,
            responseCodeDetails: codeDetails,
            confidence: decision.confidence,
          },
        },
      })
    )
  } catch (error) {
    console.error('Failed to check auto-processing:', error)
    return respondError(error instanceof Error ? error.message : 'Unknown error', 500)
  }
}
