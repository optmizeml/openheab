import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { createErrorResponse, createSuccessResponse } from '@/lib/api-utils/errors'
import { getSystemMetrics } from '@/lib/executeos/monitoring/dashboard'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function GET(request: NextRequest) {
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  
  // TODO: Check if user has admin permissions
  
  try {
    const metrics = await getSystemMetrics()
    return createSuccessResponse(metrics, 200)
  } catch (error: any) {
    console.error('Failed to get system metrics:', error)
    return createErrorResponse('METRICS_FAILED', error.message || 'Failed to get metrics', 500)
  }
}
