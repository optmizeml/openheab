import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { reverseAction } from '@/lib/executeos/action-reversal-engine'
import { requireAuth } from '@/lib/api-utils/auth'
import { validateBody } from '@/lib/api-utils/validation'
import { checkRateLimit } from '@/lib/api-utils/rate-limit'
import { verifyReversalOwnership } from '@/lib/api-utils/ownership'
import { createErrorResponse, createSuccessResponse } from '@/lib/api-utils/errors'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

const requestSchema = z.object({
  actionId: z.string().min(1, 'actionId is required'),
  idempotencyKey: z.string().optional(),
})

export async function POST(request: NextRequest) {
  // Auth guard
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  // Rate limiting
  const rateLimit = checkRateLimit(userId, '/api/action-reversal/reverse', {
    maxRequests: 20,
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
  const validation = await validateBody(request, requestSchema)
  if (!validation.success) return validation.response

  const { actionId } = validation.data

  // Ownership validation
  const ownsAction = await verifyReversalOwnership(userId, actionId)
  if (!ownsAction) {
    return createErrorResponse(
      'FORBIDDEN',
      'Action not found or does not belong to you',
      403
    )
  }

  try {
    const result = await reverseAction(userId, actionId)
    return createSuccessResponse(result, 200, {
      rateLimit: {
        remaining: rateLimit.remaining,
        resetAt: rateLimit.resetAt,
      },
    })
  } catch (error: any) {
    return createErrorResponse(
      'REVERSAL_FAILED',
      error.message || 'Failed to reverse action',
      500
    )
  }
}
