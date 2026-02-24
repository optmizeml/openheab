/**
 * POLICY BRAIN - Decision API
 * 
 * PHASE 2: Make decision before action
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { makeDecision } from '@/lib/policy/decision-engine'
import type { DecisionContext } from '@/lib/policy/decision-engine'
import { respond, buildState, respondError } from '@/lib/protocol/respond'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

export async function POST(request: NextRequest) {
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  try {
    const body = await request.json()
    const context: DecisionContext = {
      userId,
      category: body.category,
      domain: body.domain,
      actionType: body.actionType,
      riskLevel: body.riskLevel,
      confidence: body.confidence,
      reversible: body.reversible,
      amount: body.amount,
      isNewDomain: body.isNewDomain,
    }

    const decision = await makeDecision(context)

    return respond(
      buildState({
        subject: { type: 'policy_decision', fingerprint: userId },
        state: decision.decision,
        proof: {
          chain_proof: {
            reason: decision.reason,
            policyRule: decision.policyRule,
            exceptionRule: decision.exceptionRule,
          },
        },
      })
    )
  } catch (error: any) {
    console.error('Error making decision:', error)
    return respondError(error.message || 'Internal server error', 500)
  }
}
