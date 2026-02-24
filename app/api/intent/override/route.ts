/**
 * Intent override: store user-selected clarification option for a run and optionally return new plan preview.
 * Auth-guarded; ownership validated via goal -> user.
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { createClient } from '@/lib/supabase/server'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export const dynamic = 'force-dynamic'

function parseBody(body: unknown): { goalId: string; runId: string; override: { id: string; intentText: string; title?: string } } | null {
  if (!body || typeof body !== 'object') return null
  const o = body as Record<string, unknown>
  const goalId = typeof o.goalId === 'string' ? o.goalId : null
  const runId = typeof o.runId === 'string' ? o.runId : null
  const override = o.override && typeof o.override === 'object' ? o.override as Record<string, unknown> : null
  if (!goalId || !runId || !override || typeof override.id !== 'string' || typeof override.intentText !== 'string') return null
  return {
    goalId,
    runId,
    override: {
      id: override.id,
      intentText: override.intentText,
      title: typeof override.title === 'string' ? override.title : undefined,
    },
  }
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

  const parsed = parseBody(body)
  if (!parsed) {
    return NextResponse.json(
      { error: 'goalId, runId, and override { id, intentText } required' },
      { status: 400 }
    )
  }

  const supabase = await createClient()

  const { data: goal, error: goalErr } = await supabase
    .from('goals')
    .select('id, user_id')
    .eq('id', parsed.goalId)
    .single()

  if (goalErr || !goal || goal.user_id !== userId) {
    return NextResponse.json({ error: 'Goal not found or access denied' }, { status: 404 })
  }

  const { data: run } = await supabase
    .from('execution_runs')
    .select('id, metadata')
    .eq('id', parsed.runId)
    .eq('goal_id', parsed.goalId)
    .single()

  if (!run) {
    return NextResponse.json({ error: 'Run not found' }, { status: 404 })
  }

  const metadata = (run.metadata as Record<string, unknown>) || {}
  const updated = {
    ...metadata,
    intentOverride: {
      id: parsed.override.id,
      intentText: parsed.override.intentText,
      title: parsed.override.title,
      at: new Date().toISOString(),
    },
  }

  await supabase
    .from('execution_runs')
    .update({ metadata: updated, updated_at: new Date().toISOString() })
    .eq('id', parsed.runId)

  // Optional: return a new plan preview using override intent (re-run planning, no execution)
  try {
    const { generateExecutionPlan } = await import('@/lib/executeos/planner')
    const plan = await generateExecutionPlan(
      parsed.override.intentText,
      'CUSTOM_EXECUTION',
      { speed: 'normal', riskTolerance: 'medium', maxSteps: 15 },
      userId,
      'PREPARE',
      { mode: 'PREPARE', domain: 'other', actionability: 'plan_only' } as any
    )
    return NextResponse.json({
      success: true,
      intentOverride: updated.intentOverride,
      planPreview: plan,
    })
  } catch (e) {
    return NextResponse.json({
      success: true,
      intentOverride: updated.intentOverride,
      planPreview: null,
    })
  }
}
