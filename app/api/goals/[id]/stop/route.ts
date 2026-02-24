export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { emitEvent } from '@/lib/executeos/engine'
import { requireAuth } from '@/lib/api-utils/auth'
import { validateBody } from '@/lib/api-utils/validation'
import { checkRateLimit } from '@/lib/api-utils/rate-limit'
import { verifyGoalOwnership } from '@/lib/api-utils/ownership'
import { checkIdempotency, storeIdempotencyResult } from '@/lib/api-utils/idempotency'
import { createErrorResponse, createSuccessResponse } from '@/lib/api-utils/errors'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

const requestSchema = z.object({
  idempotencyKey: z.string().optional(),
})

/**
 * Stop/Pause Goal API
 * PHASE 5: API Hardening - Auth, validation, ownership, rate limit, idempotency
 */
export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  // Auth guard
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  // Rate limiting
  const rateLimit = checkRateLimit(userId, `/api/goals/${params.id}/stop`, {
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

  // Validation
  const validation = await validateBody(request, requestSchema)
  if (!validation.success) return validation.response

  const { idempotencyKey } = validation.data

  // Idempotency check
  if (idempotencyKey) {
    const idempotencyCheck = await checkIdempotency(userId, idempotencyKey, 'stop_goal')
    if (idempotencyCheck.processed) {
      return createSuccessResponse(idempotencyCheck.result, 200, {
        rateLimit: {
          remaining: rateLimit.remaining,
          resetAt: rateLimit.resetAt,
        },
      })
    }
  }

  // Ownership validation
  const ownsGoal = await verifyGoalOwnership(userId, params.id)
  if (!ownsGoal) {
    return createErrorResponse(
      'FORBIDDEN',
      'Goal not found or does not belong to you',
      403
    )
  }

  try {
    const supabase = await createClient()

    // Get goal
    const { data: goal, error: goalError } = await supabase
      .from('goals')
      .select('*, execution_runs(id, status)')
      .eq('id', params.id)
      .single()

    if (goalError || !goal) {
      return createErrorResponse(
        'NOT_FOUND',
        'Goal not found',
        404
      )
    }

    if (goal.status !== 'running') {
      // Idempotent: already stopped/paused
      const result = { success: true, status: goal.status, message: `Goal is already ${goal.status}` }
      if (idempotencyKey) {
        await storeIdempotencyResult(userId, idempotencyKey, 'stop_goal', result)
      }
      return createSuccessResponse(result, 200, {
        rateLimit: {
          remaining: rateLimit.remaining,
          resetAt: rateLimit.resetAt,
        },
      })
    }

    // Update goal status to paused
    const { error: updateError } = await supabase
      .from('goals')
      .update({
        status: 'paused',
        paused_at: new Date().toISOString(),
      })
      .eq('id', params.id)

    if (updateError) {
      return createErrorResponse(
        'UPDATE_FAILED',
        `Failed to pause goal: ${updateError.message}`,
        500
      )
    }

    // Cancel any running execution runs
    const { data: runs } = await supabase
      .from('execution_runs')
      .select('id')
      .eq('goal_id', params.id)
      .eq('status', 'running')

    if (runs && runs.length > 0) {
      for (const run of runs) {
        await supabase
          .from('execution_runs')
          .update({
            status: 'canceled',
            ended_at: new Date().toISOString(),
            error: 'Canceled by user',
          })
          .eq('id', run.id)

        // Emit event
        await emitEvent(run.id, params.id, {
          kind: 'info',
          message: 'Goal paused by user',
          data: {},
        })
      }
    }

    const result = { success: true, status: 'paused' }
    
    // Store idempotency result
    if (idempotencyKey) {
      await storeIdempotencyResult(userId, idempotencyKey, 'stop_goal', result)
    }

    return createSuccessResponse(result, 200, {
      rateLimit: {
        remaining: rateLimit.remaining,
        resetAt: rateLimit.resetAt,
      },
    })
  } catch (error: any) {
    return createErrorResponse(
      'INTERNAL_ERROR',
      error.message || 'Failed to stop goal',
      500
    )
  }
}
