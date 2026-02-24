import { NextRequest, NextResponse } from 'next/server'
import { connectorRegistry } from '@/lib/connectors'
import { requireAuth } from '@/lib/api-utils/auth'
import { checkRateLimit } from '@/lib/api-utils/rate-limit'
import { createErrorResponse, createSuccessResponse } from '@/lib/api-utils/errors'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function GET(request: NextRequest) {
  // Auth guard (dev routes still need auth)
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  // Rate limiting (more lenient for dev routes)
  const rateLimit = checkRateLimit(userId, '/api/dev/connectors', {
    maxRequests: 100,
    windowMs: 60 * 1000,
  })
  if (!rateLimit.allowed) {
    return createErrorResponse(
      'RATE_LIMIT_EXCEEDED',
      'Too many requests. Please try again later.',
      429
    )
  }

  try {
    const connectors = connectorRegistry.getAll().map(c => ({
      id: c.id,
      name: c.name,
      description: c.description,
      status: c.status,
    }))
    
    return createSuccessResponse(connectors, 200, {
      rateLimit: {
        remaining: rateLimit.remaining,
        resetAt: rateLimit.resetAt,
      },
    })
  } catch (error: any) {
    return createErrorResponse(
      'FETCH_FAILED',
      error.message || 'Failed to get connectors',
      500
    )
  }
}
