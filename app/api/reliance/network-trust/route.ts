/**
 * DEPENDENCY PROPAGATION - Network Trust Boost
 * PHASE 5
 */

import { NextRequest, NextResponse } from 'next/server'
import { calculateNetworkTrustBoost } from '@/lib/propagation/network-trust'
import { buildRequirementHeadersMinimal } from '@/lib/propagation/requirement-headers'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

export async function GET(request: NextRequest) {
  try {
    const attestationId = request.nextUrl.searchParams.get('attestationId')
    const trustedSystemsParam = request.nextUrl.searchParams.get('trustedSystems')

    if (!attestationId) {
      return NextResponse.json(
        { success: false, error: 'attestationId required' },
        { status: 400 }
      )
    }

    const trustedSystems = trustedSystemsParam
      ? trustedSystemsParam.split(',').map((s) => s.trim()).filter(Boolean)
      : []

    const result = await calculateNetworkTrustBoost(attestationId, trustedSystems)

    const headers = buildRequirementHeadersMinimal({
      recommended: true,
      required: false,
      gateMode: false,
      risk: 'low',
      reasonCodes: ['NETWORK_TRUST'],
    })

    return NextResponse.json(
      {
        success: true,
        boost: result.boost,
        relyingSystemCount: result.relyingSystemCount,
        trustedSystemCount: result.trustedSystemCount,
        message: result.message,
      },
      { headers }
    )
  } catch (error) {
    console.error('Network trust boost failed:', error)
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}
