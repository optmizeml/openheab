import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { executeGoldenFirstTask } from '@/lib/executeos/golden-first-task'
import { requireAuth } from '@/lib/api-utils/auth'
import { validateBody } from '@/lib/api-utils/validation'
import { checkRateLimit } from '@/lib/api-utils/rate-limit'
import { createErrorResponse, createSuccessResponse } from '@/lib/api-utils/errors'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

const requestSchema = z.object({
  task: z.object({
    id: z.string(),
    title: z.string(),
    description: z.string(),
    prompt: z.string(),
    expectedMode: z.enum(['THINK', 'PREPARE', 'EXECUTE']),
    proofType: z.enum(['simulated', 'real']),
    teachingPoints: z.array(z.string()),
  }),
  idempotencyKey: z.string().optional(),
})

export async function POST(request: NextRequest) {
  // Auth guard
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  // Rate limiting
  const rateLimit = checkRateLimit(userId, '/api/golden-first-task/execute', {
    maxRequests: 5,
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

  const { task } = validation.data

  try {
    const result = await executeGoldenFirstTask(userId, task)
    return createSuccessResponse(result, 200, {
      rateLimit: {
        remaining: rateLimit.remaining,
        resetAt: rateLimit.resetAt,
      },
    })
  } catch (error: any) {
    return createErrorResponse(
      'EXECUTION_FAILED',
      error.message || 'Failed to execute golden first task',
      500
    )
  }
}
