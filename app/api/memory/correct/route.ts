import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { correctBelief } from '@/lib/executeos/memory-correction'
import { requireAuth } from '@/lib/api-utils/auth'
import { validateBody } from '@/lib/api-utils/validation'
import { checkRateLimit } from '@/lib/api-utils/rate-limit'
import { verifyMemoryOwnership } from '@/lib/api-utils/ownership'
import { createErrorResponse, createSuccessResponse } from '@/lib/api-utils/errors'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

const requestSchema = z.object({
  beliefId: z.string().min(1, 'beliefId is required'),
  correction: z.string().min(1, 'correction is required'),
  newValue: z.any().optional(),
  idempotencyKey: z.string().optional(),
})

export async function POST(request: NextRequest) {
  // Auth guard
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  // Rate limiting
  const rateLimit = checkRateLimit(userId, '/api/memory/correct', {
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

  const { beliefId, correction, newValue } = validation.data

  // Ownership validation
  const ownsMemory = await verifyMemoryOwnership(userId, beliefId)
  if (!ownsMemory) {
    return createErrorResponse(
      'FORBIDDEN',
      'Memory not found or does not belong to you',
      403
    )
  }

  try {
    await correctBelief(userId, beliefId, correction, newValue)
    return createSuccessResponse({ success: true }, 200, {
      rateLimit: {
        remaining: rateLimit.remaining,
        resetAt: rateLimit.resetAt,
      },
    })
  } catch (error: any) {
    return createErrorResponse(
      'CORRECTION_FAILED',
      error.message || 'Failed to correct memory',
      500
    )
  }
}
