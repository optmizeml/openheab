export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { getConnectorsHealthSummary } from '@/lib/connectors/health-contract'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const

/**
 * GET /api/connectors/health
 * Returns all connectors health summary for current user (Connector Health Contract).
 */
export async function GET(request: NextRequest) {
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  try {
    const summary = await getConnectorsHealthSummary(userId)
    return NextResponse.json({
      connectors: summary.map((e) => ({
        connectorId: e.connectorId,
        connectorName: e.connectorName,
        status: e.status,
        lastCheckedAt: e.lastCheckedAt,
        lastSuccessAt: e.lastSuccessAt,
        lastErrorCode: e.lastErrorCode,
        lastErrorMessage: e.lastErrorMessage,
        requiredScopes: e.requiredScopes,
      })),
    })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to fetch connector health'
    return NextResponse.json({ connectors: [], error: message }, { status: 200 })
  }
}
