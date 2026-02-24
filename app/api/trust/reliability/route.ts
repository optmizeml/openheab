/**
 * Trust: Reliability Score
 * Private metric: % of responsibilities completed without user intervention.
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

  const supabase = await createClient()

  const { data: goals } = await supabase
    .from('goals')
    .select('id')
    .eq('user_id', userId)

  const goalIds = (goals || []).map(g => g.id)
  const empty = { score: null, total: 0, withoutIntervention: 0, completed: 0 }
  if (goalIds.length === 0) {
    return respond(
      buildState({
        subject: { type: 'reliability', fingerprint: userId },
        state: 'empty',
        proof: { chain_proof: empty },
      })
    )
  }

  const { data: terminalRuns } = await supabase
    .from('execution_runs')
    .select('id, status, metadata, goal_id')
    .in('goal_id', goalIds)
    .in('status', ['completed', 'failed', 'canceled'])

  if (!terminalRuns?.length) {
    return respond(
      buildState({
        subject: { type: 'reliability', fingerprint: userId },
        state: 'empty',
        proof: { chain_proof: empty },
      })
    )
  }
  const completed = (terminalRuns || []).filter(r => r.status === 'completed')
  const hadNeedsYou = completed.filter(r => {
    const m = (r.metadata as Record<string, unknown>) || {}
    return m.hadNeedsYou === true || m.terminal === 'NEEDS_YOU' || m.terminal === 'execution_paused'
  })
  const withoutIntervention = completed.length - hadNeedsYou.length
  const total = (terminalRuns || []).length
  const score = total > 0 ? Math.round((withoutIntervention / total) * 100) : null

  return respond(
    buildState({
      subject: { type: 'reliability', fingerprint: userId },
      state: 'computed',
      proof: {
        chain_proof: {
          score,
          total,
          withoutIntervention,
          completed: completed.length,
        },
      },
    })
  )
}
