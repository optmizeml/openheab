/**
 * ECOSYSTEM CONVERSION LAYER - Risk Reduction API
 * 
 * PHASE 1: Calculate expected risk reduction
 */

import { NextRequest, NextResponse } from 'next/server'
import { calculateRiskReduction } from '@/lib/ecosystem/risk-reduction'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

export async function GET(request: NextRequest) {
  try {
    const organizationId = request.nextUrl.searchParams.get('organizationId')
    const attestationId = request.nextUrl.searchParams.get('attestationId')
    const counterpartySystem = request.nextUrl.searchParams.get('counterpartySystem')

    if (!organizationId || !attestationId) {
      return NextResponse.json(
        { success: false, error: 'organizationId and attestationId required' },
        { status: 400 }
      )
    }

    const result = await calculateRiskReduction(
      organizationId,
      attestationId,
      counterpartySystem || undefined
    )

    return NextResponse.json({
      success: true,
      message: `Accepting this request with ExecutionOS verification reduces operational risk by ${result.riskReductionPercentage}%`,
      riskReduction: result,
    })
  } catch (error) {
    console.error('Failed to calculate risk reduction:', error)
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}
