import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { getConfidenceDial, setConfidenceDial } from '@/lib/executeos/confidence-dial'
import { requireAuth } from '@/lib/api-utils/auth'
import { validateQuery, validateBody } from '@/lib/api-utils/validation'
import { checkRateLimit } from '@/lib/api-utils/rate-limit'
import { createErrorResponse, createSuccessResponse } from '@/lib/api-utils/errors'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

const querySchema = z.object({
  userId: z.string().optional(), // Optional for backward compat
})

const postSchema = z.object({
  level: z.enum(['conservative', 'standard', 'aggressive']),
  idempotencyKey: z.string().optional(),
})

export async function GET(request: NextRequest) {
  // Auth guard
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  // Rate limiting
  const rateLimit = checkRateLimit(userId, '/api/confidence-dial', {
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

  // Validation (optional for backward compat)
  validateQuery(request, querySchema)

  try {
    const settings = await getConfidenceDial(userId)
    return createSuccessResponse(settings, 200, {
      rateLimit: {
        remaining: rateLimit.remaining,
        resetAt: rateLimit.resetAt,
      },
    })
  } catch (error: any) {
    return createErrorResponse(
      'FETCH_FAILED',
      error.message || 'Failed to get confidence dial',
      500
    )
  }
}

export async function POST(request: NextRequest) {
  // Auth guard
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  // Rate limiting
  const rateLimit = checkRateLimit(userId, '/api/confidence-dial', {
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
  const validation = await validateBody(request, postSchema)
  if (!validation.success) return validation.response

  const { level } = validation.data

  try {
    await setConfidenceDial(userId, level)
    return createSuccessResponse({ success: true }, 200, {
      rateLimit: {
        remaining: rateLimit.remaining,
        resetAt: rateLimit.resetAt,
      },
    })
  } catch (error: any) {
    return createErrorResponse(
      'UPDATE_FAILED',
      error.message || 'Failed to set confidence dial',
      500
    )
  }
}
