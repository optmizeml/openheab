import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { createErrorResponse, createSuccessResponse } from '@/lib/api-utils/errors'
import { getWorkspaceAnalytics } from '@/lib/executeos/enterprise/analytics'
import { z } from 'zod'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

const querySchema = z.object({
  period: z.enum(['day', 'week', 'month', 'year']).optional().default('month'),
})

export async function GET(
  request: NextRequest,
  { params }: { params: { workspaceId: string } }
) {
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth
  
  const workspaceId = params.workspaceId
  
  // Validate query params
  const { searchParams } = new URL(request.url)
  const period = searchParams.get('period') || 'month'
  
  const validation = querySchema.safeParse({ period })
  if (!validation.success) {
    return createErrorResponse('INVALID_PARAMS', 'Invalid period parameter', 400)
  }
  
  try {
    // TODO: Check workspace membership and permissions
    // For now, allow if user is authenticated
    
    const analytics = await getWorkspaceAnalytics(workspaceId, validation.data.period)
    
    return createSuccessResponse(analytics, 200)
  } catch (error: any) {
    console.error('Failed to get workspace analytics:', error)
    return createErrorResponse('ANALYTICS_FAILED', error.message || 'Failed to get analytics', 500)
  }
}
