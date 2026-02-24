/**
 * POLICY BRAIN - Policies API
 * 
 * PHASE 7: Get and update user policies
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { getAllUserPolicies, upsertUserPolicy } from '@/lib/policy/user-policy'
import type { PolicyCategory, ActionRule } from '@/lib/policy/user-policy'
import { respond, buildState, respondError } from '@/lib/protocol/respond'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

export async function GET(request: NextRequest) {
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  try {
    const policies = await getAllUserPolicies(userId)

    return respond(
      buildState({
        subject: { type: 'user_policies', fingerprint: userId },
        state: 'list',
        proof: {
          chain_proof: {
            policies: policies.map((p) => ({
              category: p.category,
              actionRule: p.actionRule,
              maxAmount: p.maxAmount,
              confidenceThreshold: p.confidenceThreshold,
              timeBufferDays: p.timeBufferDays,
            })),
          },
        },
      })
    )
  } catch (error: any) {
    console.error('Error fetching policies:', error)
    return respondError(error.message || 'Internal server error', 500)
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  try {
    const body = await request.json()
    const { category, actionRule, maxAmount, confidenceThreshold, timeBufferDays } = body

    if (!category || !actionRule) {
      return respondError('category and actionRule required', 400)
    }

    const policy = await upsertUserPolicy(userId, {
      category: category as PolicyCategory,
      actionRule: actionRule as ActionRule,
      maxAmount: maxAmount ? parseFloat(maxAmount) : undefined,
      confidenceThreshold: (confidenceThreshold || 'very_likely') as any,
      timeBufferDays: timeBufferDays || 0,
      escalationPreference: 'notify',
    })

    return respond(
      buildState({
        subject: { type: 'user_policies', fingerprint: userId },
        state: 'updated',
        proof: {
          chain_proof: {
            category: policy.category,
            actionRule: policy.actionRule,
            maxAmount: policy.maxAmount,
            confidenceThreshold: policy.confidenceThreshold,
            timeBufferDays: policy.timeBufferDays,
          },
        },
      })
    )
  } catch (error: any) {
    console.error('Error updating policy:', error)
    return respondError(error.message || 'Internal server error', 500)
  }
}
