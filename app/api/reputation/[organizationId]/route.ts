/**
 * COORDINATION GRAVITY LAYER — Public Reputation API. Returns OperationalState.
 * GET /api/reputation/:organizationId
 */

import { NextRequest } from 'next/server'
import { getOperationalReputation } from '@/lib/gravity/reputation'
import { respond, buildState, respondError } from '@/lib/protocol/respond'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ organizationId: string }> }
) {
  try {
    const { organizationId } = await params

    if (!organizationId) {
      return respondError('Missing organization_id', 400)
    }

    const reputation = await getOperationalReputation(organizationId)

    const { getParticipationClass } = await import('@/lib/gravity/participation')
    const participationClass = await getParticipationClass(organizationId)

    let operationalDragScore = 0
    let recommendedPartnerMode: 'prefer_native' | 'allow_connected' | 'avoid_unverified' | 'block_adversarial' = 'allow_connected'

    if (participationClass === 'native') {
      operationalDragScore = 0.1
      recommendedPartnerMode = 'prefer_native'
    } else if (participationClass === 'connected') {
      operationalDragScore = 0.3
      recommendedPartnerMode = 'allow_connected'
    } else if (participationClass === 'unverified') {
      operationalDragScore = 0.7
      recommendedPartnerMode = 'avoid_unverified'
    } else if (participationClass === 'adversarial') {
      operationalDragScore = 1.0
      recommendedPartnerMode = 'block_adversarial'
    }

    const manualReviewMinutesSaved = {
      native: 40,
      connected: 35,
      unverified: 20,
      adversarial: 0,
    }[participationClass] ?? 20

    return respond(
      buildState({
        subject: { type: 'reputation', fingerprint: organizationId },
        state: 'computed',
        proof: {
          chain_proof: {
            organization_id: organizationId,
            reputation_score: reputation.reputation_score,
            recommended_partner_mode: recommendedPartnerMode,
            operational_drag_score: operationalDragScore,
            estimated_manual_review_minutes_saved_per_100_tx: manualReviewMinutesSaved,
          },
        },
      })
    )
  } catch (e) {
    console.error('[Reputation] Get failed:', e)
    return respondError((e as Error).message, 500)
  }
}
