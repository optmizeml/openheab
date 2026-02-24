export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { createSuccessResponse } from '@/lib/api-utils/errors'
import { getSystemHealth } from '@/lib/executeos/monitoring/dashboard'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function GET(request: NextRequest) {
  try {
    const health = await getSystemHealth()
    return createSuccessResponse(health, 200)
  } catch (error: any) {
    console.error('Failed to get system health:', error)
    return NextResponse.json(
      {
        status: 'unhealthy',
        timestamp: new Date().toISOString(),
        checks: [],
        error: error.message,
      },
      { status: 500 }
    )
  }
}
