import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { forgetBelief } from '@/lib/executeos/memory-correction'
import { requireAuth } from '@/lib/api-utils/auth'
import { validateBody } from '@/lib/api-utils/validation'
import { checkRateLimit } from '@/lib/api-utils/rate-limit'
import { verifyMemoryOwnership } from '@/lib/api-utils/ownership'
import { createErrorResponse, createSuccessResponse } from '@/lib/api-utils/errors'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

const requestSchema = z.object({
  beliefId: z.string().min(1, 'beliefId is required'),
  reason: z.string().optional(),
  idempotencyKey: z.string().optional(),
})

export async function POST(request: NextRequest) {
  // Auth guard
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  // Rate limiting
  const rateLimit = checkRateLimit(userId, '/api/memory/forget', {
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

  const { beliefId, reason } = validation.data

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
    await forgetBelief(userId, beliefId, reason || 'User requested to forget')
    return createSuccessResponse({ success: true }, 200, {
      rateLimit: {
        remaining: rateLimit.remaining,
        resetAt: rateLimit.resetAt,
      },
    })
  } catch (error: any) {
    return createErrorResponse(
      'FORGET_FAILED',
      error.message || 'Failed to forget memory',
      500
    )
  }
}
