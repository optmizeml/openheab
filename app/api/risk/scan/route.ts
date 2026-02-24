/**
 * PHASE 1: Trigger passive scan
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { runPassiveScan } from '@/lib/risk/passive-scan'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function POST(request: NextRequest) {
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  const signals = await runPassiveScan(userId)
  
  return NextResponse.json({
    signalsFound: signals.length,
    signals: signals.map(s => ({
      id: s.id,
      type: s.type,
      confidence: s.confidence,
      description: s.description,
      detectedAt: s.detectedAt,
    })),
  })
}
