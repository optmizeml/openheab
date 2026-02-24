/**
 * COORDINATION GRAVITY LAYER — Compatibility Score API
 * GET /api/compatibility/:organizationId?counterparty_id=...
 * Returns compatibility score for counterparty selection.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { computeCompatibilityScore, getRecommendedCounterparties } from '@/lib/gravity/compatibility'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ organizationId: string }> }
) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { organizationId } = await params
    const searchParams = request.nextUrl.searchParams
    const counterpartyId = searchParams.get('counterparty_id')

    if (!organizationId) {
      return NextResponse.json({ error: 'Missing organization_id' }, { status: 400 })
    }

    // If counterparty_id provided, return compatibility score
    if (counterpartyId) {
      const score = await computeCompatibilityScore({
        orgAId: organizationId,
        orgBId: counterpartyId,
      })

      return NextResponse.json({
        organization_id: organizationId,
        counterparty_id: counterpartyId,
        compatibility_score: score,
        factors: {
          shared_settlement_success: score > 0.7 ? 'high' : score > 0.4 ? 'medium' : 'low',
          integration_match: score > 0.8 ? 'matched' : 'mismatched',
        },
      })
    }

    // Otherwise return recommended counterparties
    const recommended = await getRecommendedCounterparties({
      organizationId,
      limit: 10,
    })

    // ECL SECTION 4: Add operational drag score
    const { getParticipationClass } = await import('@/lib/gravity/participation')
    const participationClass = await getParticipationClass(organizationId)
    
    let operationalDragScore = 0.5
    if (participationClass === 'native') {
      operationalDragScore = 0.1
    } else if (participationClass === 'connected') {
      operationalDragScore = 0.3
    } else if (participationClass === 'unverified') {
      operationalDragScore = 0.7
    } else if (participationClass === 'adversarial') {
      operationalDragScore = 1.0
    }
    
    return NextResponse.json({
      organization_id: organizationId,
      recommended_counterparties: recommended,
      operational_drag_score: operationalDragScore,
      recommended_partner_mode: participationClass === 'native' ? 'prefer_native' :
                                participationClass === 'connected' ? 'allow_connected' :
                                participationClass === 'unverified' ? 'avoid_unverified' : 'block_adversarial',
    })
  } catch (e) {
    console.error('[Compatibility] Get failed:', e)
    return NextResponse.json(
      { error: 'Compatibility query failed', message: (e as Error).message },
      { status: 500 }
    )
  }
}
