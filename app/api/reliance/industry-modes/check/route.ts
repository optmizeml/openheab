/**
 * DEPENDENCY PROPAGATION - Check Industry Mode Compliance. PHASE 6. Returns OperationalState.
 */

import { NextRequest, NextResponse } from 'next/server'
import { checkIndustryModeCompliance } from '@/lib/propagation/industry-modes'
import { buildRequirementHeadersMinimal } from '@/lib/propagation/requirement-headers'
import { buildState, respondError } from '@/lib/protocol/respond'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { modeKey, attestationTypesPresent, riskScore, guaranteesPresent } = body

    if (!modeKey || !Array.isArray(attestationTypesPresent) || riskScore == null) {
      return respondError('modeKey, attestationTypesPresent, and riskScore required', 400)
    }

    const result = await checkIndustryModeCompliance(modeKey, {
      attestationTypesPresent,
      riskScore: Number(riskScore),
      guaranteesPresent,
    })

    const headers = buildRequirementHeadersMinimal({
      recommended: true,
      required: !result.compliant,
      gateMode: !result.compliant,
      risk: result.compliant ? 'low' : 'high',
      reasonCodes: ['INDUSTRY_MODE_CHECK'],
    })

    const state = buildState({
      subject: { type: 'industry_mode', fingerprint: modeKey },
      state: result.compliant ? 'compliant' : 'non_compliant',
      proof: { chain_proof: { compliant: result.compliant, missing: result.missing } },
    })
    return NextResponse.json(state, { headers })
  } catch (error) {
    console.error('Industry mode check failed:', error)
    return respondError(error instanceof Error ? error.message : 'Unknown error', 500)
  }
}
