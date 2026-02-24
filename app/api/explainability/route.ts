/**
 * Explainability API
 * Generates explainability data for a decision
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { validateBody } from '@/lib/api-utils/validation'
import { checkRateLimit } from '@/lib/api-utils/rate-limit'
import { createErrorResponse, createSuccessResponse } from '@/lib/api-utils/errors'
import { generateExplainability } from '@/lib/executeos/explainability-engine'
import { z } from 'zod'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

const requestSchema = z.object({
  routerOutput: z.any(), // RouterOutput type
  plan: z.any().optional(), // ExecutionPlan type
  message: z.string().optional(),
})

export async function POST(request: NextRequest) {
  // Auth guard
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  // Rate limiting
  const rateLimit = checkRateLimit(userId, '/api/explainability', {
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

  const { routerOutput, plan, message } = validation.data

  try {
    const explainability = await generateExplainability(routerOutput, plan, {
      message: message || '',
      userId,
    })
    return createSuccessResponse(explainability, 200, {
      rateLimit: {
        remaining: rateLimit.remaining,
        resetAt: rateLimit.resetAt,
      },
    })
  } catch (error: any) {
    return createErrorResponse(
      'GENERATION_FAILED',
      error.message || 'Failed to generate explainability',
      500
    )
  }
}
