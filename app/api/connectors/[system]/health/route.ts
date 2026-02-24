export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { getConnectorHealth } from '@/lib/connectors/health-contract'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const

/**
 * GET /api/connectors/:system/health
 * Returns single connector health (Connector Health Contract).
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ system: string }> }
) {
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  const { system: connectorId } = await params
  if (!connectorId) {
    return NextResponse.json({ error: 'Connector name required' }, { status: 400 })
  }

  try {
    const entry = await getConnectorHealth(userId, connectorId)
    if (!entry) {
      return NextResponse.json(
        { error: 'Connector not found', connectorId },
        { status: 404 }
      )
    }
    return NextResponse.json({
      connectorId: entry.connectorId,
      connectorName: entry.connectorName,
      status: entry.status,
      lastCheckedAt: entry.lastCheckedAt,
      lastSuccessAt: entry.lastSuccessAt,
      lastErrorCode: entry.lastErrorCode,
      lastErrorMessage: entry.lastErrorMessage,
      requiredScopes: entry.requiredScopes,
    })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to fetch connector health'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
