/**
 * DEPENDENCY PROPAGATION - Create Reliance Chain
 * PHASE 3. Returns OperationalState.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createRelianceChain } from '@/lib/propagation/reliance-chain'
import { recordAttestationReliance } from '@/lib/propagation/network-trust'
import { buildRequirementHeaders } from '@/lib/propagation/requirement-signals'
import { buildState, respondError } from '@/lib/protocol/respond'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const {
      rootAttestationId,
      chainDepth,
      upstreamVerificationProof,
      inheritedConfidence,
      downstreamSystem,
      downstreamWorkflow,
    } = body

    if (!rootAttestationId || !downstreamSystem || inheritedConfidence == null) {
      return respondError(
        'rootAttestationId, downstreamSystem, inheritedConfidence, and upstreamVerificationProof required',
        400
      )
    }

    const chain = await createRelianceChain({
      rootAttestationId,
      chainDepth,
      upstreamVerificationProof: upstreamVerificationProof ?? {},
      inheritedConfidence: Number(inheritedConfidence),
      downstreamSystem,
      downstreamWorkflow,
    })

    await recordAttestationReliance(rootAttestationId, downstreamSystem, downstreamWorkflow)

    const headers = buildRequirementHeaders({
      recommended: true,
      required: false,
      risk: 'low',
    })

    const chainPayload = {
      id: chain.id,
      rootAttestationId: chain.rootAttestationId,
      chainDepth: chain.chainDepth,
      inheritedConfidence: chain.inheritedConfidence,
      downstreamSystem: chain.downstreamSystem,
      downstreamWorkflow: chain.downstreamWorkflow,
      createdAt: chain.createdAt.toISOString(),
    }
    const state = buildState({
      subject: { type: 'reliance_chain', fingerprint: rootAttestationId },
      state: 'registered',
      proof: { chain_proof: chainPayload },
    })
    return NextResponse.json(state, { headers })
  } catch (error) {
    console.error('Create reliance chain failed:', error)
    return respondError(error instanceof Error ? error.message : 'Unknown error', 500)
  }
}
