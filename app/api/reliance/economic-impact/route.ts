/**
 * ECONOMIC ENFORCEMENT LAYER — Economic impact endpoint
 * GET /api/reliance/economic-impact?system=...
 */

import { NextRequest, NextResponse } from 'next/server'
import { getEconomicImpact } from '@/lib/enforcement/economic-impact'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const system = searchParams.get('system')
  const organizationId = searchParams.get('organization_id') ?? undefined
  const lastNDays = searchParams.get('days') ? parseInt(searchParams.get('days')!, 10) : 30

  if (!system) {
    return NextResponse.json(
      { error: 'Query parameter "system" required' },
      { status: 400 }
    )
  }

  const impact = await getEconomicImpact(system, { organizationId, lastNDays })
  return NextResponse.json(impact)
}
