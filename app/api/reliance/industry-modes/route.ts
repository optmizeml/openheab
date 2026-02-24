/**
 * DEPENDENCY PROPAGATION - Industry Modes. PHASE 6. Returns OperationalState.
 */

import { NextRequest, NextResponse } from 'next/server'
import { listIndustryModes, getIndustryMode } from '@/lib/propagation/industry-modes'
import { buildRequirementHeadersMinimal } from '@/lib/propagation/requirement-headers'
import { buildState, respondError } from '@/lib/protocol/respond'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

export async function GET(request: NextRequest) {
  try {
    const modeKey = request.nextUrl.searchParams.get('mode')

    const headers = buildRequirementHeadersMinimal({
      recommended: true,
      required: false,
      gateMode: false,
      risk: 'low',
      reasonCodes: ['INDUSTRY_MODES'],
    })

    if (modeKey) {
      const mode = await getIndustryMode(modeKey)
      if (!mode) {
        return respondError('Industry mode not found', 404)
      }
      const state = buildState({
        subject: { type: 'industry_mode', fingerprint: modeKey },
        state: 'available',
        proof: {
          chain_proof: {
            mode: {
              modeKey: mode.modeKey,
              name: mode.name,
              requiredGuarantees: mode.requiredGuarantees,
              acceptableRiskThreshold: mode.acceptableRiskThreshold,
              requiredAttestationTypes: mode.requiredAttestationTypes,
              configJson: mode.configJson,
            },
          },
        },
      })
      return NextResponse.json(state, { headers })
    }

    const modes = await listIndustryModes()
    const state = buildState({
      subject: { type: 'industry_modes', fingerprint: 'list' },
      state: 'list',
      proof: {
        chain_proof: {
          modes: modes.map((m) => ({
            modeKey: m.modeKey,
            name: m.name,
            requiredGuarantees: m.requiredGuarantees,
            acceptableRiskThreshold: m.acceptableRiskThreshold,
            requiredAttestationTypes: m.requiredAttestationTypes,
          })),
        },
      },
    })
    return NextResponse.json(state, { headers })
  } catch (error) {
    console.error('Industry modes failed:', error)
    return respondError(error instanceof Error ? error.message : 'Unknown error', 500)
  }
}
