/**
 * DEPENDENCY PROPAGATION - Reliance Chain. PHASE 3. Returns OperationalState.
 */

import { NextRequest, NextResponse } from 'next/server'
import { getRelianceChain } from '@/lib/propagation/reliance-chain'
import { buildRequirementHeaders } from '@/lib/propagation/requirement-signals'
import { buildState, respondError } from '@/lib/protocol/respond'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const chain = await getRelianceChain(id)

    if (!chain) {
      return respondError('Chain not found', 404)
    }

    const headers = buildRequirementHeaders({
      recommended: true,
      required: false,
      risk: 'low',
    })

    const state = buildState({
      subject: { type: 'reliance_chain', fingerprint: id },
      state: 'available',
      proof: {
        chain_proof: {
          id: chain.id,
          rootAttestationId: chain.rootAttestationId,
          chainDepth: chain.chainDepth,
          upstreamVerificationProof: chain.upstreamVerificationProof,
          inheritedConfidence: chain.inheritedConfidence,
          downstreamSystem: chain.downstreamSystem,
          downstreamWorkflow: chain.downstreamWorkflow,
          createdAt: chain.createdAt.toISOString(),
        },
      },
    })
    return NextResponse.json(state, { headers })
  } catch (error) {
    console.error('Get reliance chain failed:', error)
    return respondError(error instanceof Error ? error.message : 'Unknown error', 500)
  }
}
