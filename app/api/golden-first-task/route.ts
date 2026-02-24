import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { getGoldenFirstTask } from '@/lib/executeos/golden-first-task'
import { requireAuth } from '@/lib/api-utils/auth'
import { validateQuery } from '@/lib/api-utils/validation'
import { checkRateLimit } from '@/lib/api-utils/rate-limit'
import { createErrorResponse, createSuccessResponse } from '@/lib/api-utils/errors'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

const querySchema = z.object({
  userId: z.string().optional(), // Optional for backward compat, but auth takes precedence
})

export async function GET(request: NextRequest) {
  // Auth guard
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  // Rate limiting
  const rateLimit = checkRateLimit(userId, '/api/golden-first-task', {
    maxRequests: 10,
    windowMs: 60 * 1000,
  })
  if (!rateLimit.allowed) {
    return createErrorResponse(
      'RATE_LIMIT_EXCEEDED',
      'Too many requests. Please try again later.',
      429
    )
  }

  // Validation (optional for backward compat)
  const validation = validateQuery(request, querySchema)
  // Use authenticated userId, not query param
  const queryUserId = validation.success ? validation.data.userId : null

  try {
    const task = await getGoldenFirstTask(userId)
    return createSuccessResponse(task, 200, {
      rateLimit: {
        remaining: rateLimit.remaining,
        resetAt: rateLimit.resetAt,
      },
    })
  } catch (error: any) {
    return createErrorResponse(
      'TASK_FETCH_FAILED',
      error.message || 'Failed to get golden first task',
      500
    )
  }
}
