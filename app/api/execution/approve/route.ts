/**
 * Approve execution (Assist mode): create goal+run from intent envelope after user approval.
 * Called when user clicks "Approve to execute" in Assist mode; does not auto-run without this.
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/api-utils/auth'
import type { IntentEnvelopeForGoal } from '@/lib/executeos/engine'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

function isValidEnvelope(body: unknown): body is IntentEnvelopeForGoal {
  if (!body || typeof body !== 'object') return false
  const o = body as Record<string, unknown>
  return (
    typeof o.userText === 'string' &&
    typeof o.source === 'string' &&
    typeof o.clientActionId === 'string'
  )
}

export async function POST(request: NextRequest) {
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  if (!isValidEnvelope(body)) {
    return NextResponse.json(
      { error: 'Missing or invalid intentEnvelope (userText, source, clientActionId required)' },
      { status: 400 }
    )
  }

  try {
    const { createGoalFromIntent } = await import('@/lib/executeos/engine')
    const { goalId, runId } = await createGoalFromIntent(userId, body as IntentEnvelopeForGoal)
    const { addBreadcrumb } = await import('@/lib/utils/sentry-integration')
    addBreadcrumb('approval -> execution: goal+run created', 'execution', 'info', { goalId, runId })
    return NextResponse.json({ goalId, runId, status: 'RUN_STARTED' })
  } catch (err: any) {
    if (err?.code === 'RUN_ALREADY_ACTIVE' && err.goalId && err.runId) {
      return NextResponse.json(
        { error: 'RUN_ALREADY_ACTIVE', goalId: err.goalId, runId: err.runId },
        { status: 409 }
      )
    }
    console.error('approve-execution failed:', err)
    return NextResponse.json(
      { error: 'Execution failed to start' },
      { status: 500 }
    )
  }
}
