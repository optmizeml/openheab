/**
 * ECOSYSTEM CONVERSION LAYER - Conditional Decision API. PHASE 2. Returns OperationalState.
 */

import { NextRequest, NextResponse } from 'next/server'
import { makeConditionalDecision } from '@/lib/ecosystem/conditional-decision'
import { buildRequirementHeadersMinimal } from '@/lib/propagation/requirement-headers'
import { buildState, respondError } from '@/lib/protocol/respond'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { actionType, attestationId, organizationFingerprint, counterpartySystem } = body

    if (!actionType || !attestationId || !organizationFingerprint) {
      return respondError('Missing required fields', 400)
    }

    const decision = await makeConditionalDecision({
      actionType,
      attestationId,
      organizationFingerprint,
      counterpartySystem,
    })

    const risk = decision.decision === 'reject' ? 'high' : decision.decision === 'approve' ? 'low' : 'medium'
    const headers = buildRequirementHeadersMinimal({
      recommended: true,
      required: decision.decision === 'reject',
      gateMode: (risk as string) === 'high' || (risk as string) === 'critical',
      risk: risk as 'low' | 'medium' | 'high' | 'critical',
      reasonCodes: ['CONDITIONAL_DECISION'],
    })

    const state = buildState({
      subject: { type: 'conditional_decision', fingerprint: attestationId },
      state: decision.decision,
      proof: {
        chain_proof: {
          confidence: decision.confidence,
          recommendedHandling: decision.recommendedHandling,
          riskReductionPercentage: decision.riskReductionPercentage,
          responseCode: decision.responseCode,
          reason: decision.reason,
        },
      },
    })
    return NextResponse.json(state, { headers })
  } catch (error) {
    console.error('Failed to make conditional decision:', error)
    return respondError(error instanceof Error ? error.message : 'Unknown error', 500)
  }
}
