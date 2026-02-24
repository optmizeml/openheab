/**
 * Trust: Decision Transparency
 * Each run records why this action was chosen. Returns recent action/result events with reasoning as OperationalState.
 */
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { respond, buildState } from '@/lib/protocol/respond'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  const { searchParams } = new URL(request.url)
  const limit = Math.min(parseInt(searchParams.get('limit') || '20', 10), 50)

  const supabase = await createClient()

  const { data: goals } = await supabase
    .from('goals')
    .select('id')
    .eq('user_id', userId)

  const goalIds = (goals || []).map(g => g.id)
  if (goalIds.length === 0) {
    return respond(
      buildState({
        subject: { type: 'trust_decisions', fingerprint: userId },
        state: 'list',
        proof: { chain_proof: { decisions: [] } },
      })
    )
  }

  const { data: events } = await supabase
    .from('execution_events')
    .select('id, run_id, goal_id, kind, message, data_json, ts')
    .in('goal_id', goalIds)
    .in('kind', ['action', 'result', 'plan_step_completed', 'plan_step_simulated', 'step_contract'])
    .order('ts', { ascending: false })
    .limit(limit)

  const decisions = (events || []).map(e => {
    const data = (e.data_json as Record<string, unknown>) || {}
    const reason = (data.reason as string) || (data.reasoning as string) || (data.explanation as string) || e.message
    return {
      id: e.id,
      runId: e.run_id,
      goalId: e.goal_id,
      kind: e.kind,
      message: e.message,
      reason: typeof reason === 'string' ? reason : undefined,
      ts: e.ts,
    }
  })

  return respond(
    buildState({
      subject: { type: 'trust_decisions', fingerprint: userId },
      state: 'list',
      proof: { chain_proof: { decisions } },
    })
  )
}
