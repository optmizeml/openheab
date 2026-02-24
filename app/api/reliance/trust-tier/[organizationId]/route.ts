/**
 * ECOSYSTEM CONVERSION LAYER - Trust Tier API. PHASE 6. Returns OperationalState.
 */

import { NextRequest } from 'next/server'
import { getTrustTier, calculateTrustTier } from '@/lib/ecosystem/trust-tiers'
import { respond, buildState, respondError } from '@/lib/protocol/respond'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ organizationId: string }> }
) {
  try {
    const { organizationId } = await params
    const recalculate = request.nextUrl.searchParams.get('recalculate') === 'true'

    const tier = recalculate
      ? await calculateTrustTier(organizationId)
      : await getTrustTier(organizationId)

    return respond(
      buildState({
        subject: { type: 'trust_tier', fingerprint: organizationId },
        state: tier.trustTier,
        proof: {
          chain_proof: {
            organizationId: tier.organizationId,
            reliabilityScore: tier.reliabilityScore,
            trustTier: tier.trustTier,
            revokedAttestationsCount: tier.revokedAttestationsCount,
            successfulGuaranteesCount: tier.successfulGuaranteesCount,
            remediationSpeedHours: tier.remediationSpeedHours,
            policyComplianceScore: tier.policyComplianceScore,
            totalAttestations: tier.totalAttestations,
          },
        },
      })
    )
  } catch (error) {
    console.error('Failed to get trust tier:', error)
    return respondError(error instanceof Error ? error.message : 'Unknown error', 500)
  }
}
