import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { reviewMemory } from '@/lib/executeos/memory-correction'
import { requireAuth } from '@/lib/api-utils/auth'
import { validateQuery } from '@/lib/api-utils/validation'
import { checkRateLimit } from '@/lib/api-utils/rate-limit'
import { createErrorResponse, createSuccessResponse } from '@/lib/api-utils/errors'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

const querySchema = z.object({
  limit: z.string().optional().default('50').transform((val) => {
    const num = parseInt(val, 10)
    return isNaN(num) ? 50 : Math.min(Math.max(num, 1), 100)
  }),
})

export async function GET(request: NextRequest) {
  // Auth guard
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  // Rate limiting
  const rateLimit = checkRateLimit(userId, '/api/memory/review', {
    maxRequests: 30,
    windowMs: 60 * 1000,
  })
  if (!rateLimit.allowed) {
    return createErrorResponse(
      'RATE_LIMIT_EXCEEDED',
      'Too many requests. Please try again later.',
      429
    )
  }

  // Validation
  const validation = validateQuery(request, querySchema)
  if (!validation.success) return validation.response

  const { limit } = validation.data

  try {
    const result = await reviewMemory(userId, { limit: Math.min(limit, 100) })
    return createSuccessResponse(result, 200, {
      rateLimit: {
        remaining: rateLimit.remaining,
        resetAt: rateLimit.resetAt,
      },
    })
  } catch (error: any) {
    return createErrorResponse(
      'REVIEW_FAILED',
      error.message || 'Failed to review memory',
      500
    )
  }
}
