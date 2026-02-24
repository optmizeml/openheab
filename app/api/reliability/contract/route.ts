/**
 * Super Reliability: public contract for terminal states and proof.
 * Used by e2e and ship verification to ensure invariants are deployed.
 */

import { TERMINAL_STATES, SIDE_EFFECT_ACTIONS } from '@/lib/executeos/reliability-terminal'
import { NextResponse } from 'next/server'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export const dynamic = 'force-dynamic'

export async function GET() {
  return NextResponse.json({
    terminalStates: TERMINAL_STATES,
    sideEffectActions: [...SIDE_EFFECT_ACTIONS],
    contract: 'super-reliability-v1',
  })
}
