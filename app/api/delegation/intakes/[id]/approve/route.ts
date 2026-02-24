/**
 * POST /api/delegation/intakes/[id]/approve
 * Auth required. Approve intake -> create goal, run execution.
 * Idempotent: if already approved, return existing goalId/runId.
 */
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { checkRateLimit } from '@/lib/rate-limit'
import { createGoalFromIntent } from '@/lib/executeos/engine'
import { createIntentEnvelope } from '@/lib/executeos/intent-envelope'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export const dynamic = 'force-dynamic'

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  const { allowed, retryAfter } = await checkRateLimit({ scope: 'delegation_approve', request, userId })
  if (!allowed) {
    return NextResponse.json(
      { error: 'Too many requests. Please try again later.', retryAfter },
      { status: 429, headers: retryAfter ? { 'Retry-After': String(retryAfter) } : undefined }
    )
  }

  const supabase = createClient()

  const { data: intake } = await supabase
    .from('delegation_intakes')
    .select('id, link_id, responsibility_text, status, goal_id, run_id')
    .eq('id', params.id)
    .single()

  if (!intake) {
    return NextResponse.json({ error: 'Intake not found' }, { status: 404 })
  }

  const { data: link } = await supabase
    .from('delegation_links')
    .select('user_id')
    .eq('id', intake.link_id)
    .single()

  if (!link || link.user_id !== userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
  }

  // Idempotent: already approved -> return existing run info
  if (intake.status === 'approved' || intake.status === 'accepted') {
    const goalId = (intake as { goal_id?: string }).goal_id
    const runId = (intake as { run_id?: string }).run_id
    return NextResponse.json({ status: 'approved', goalId: goalId ?? null, runId: runId ?? null })
  }

  // Declined is terminal
  if (intake.status === 'declined') {
    return NextResponse.json({ error: 'Already declined.' }, { status: 409 })
  }

  const intentText = intake.responsibility_text
  const envelope = createIntentEnvelope({ userText: intentText, source: 'chat_input' })

  try {
    const { goalId, runId } = await createGoalFromIntent(userId, envelope as any, undefined, {
      intentText,
      intentReceipt: { parsedGoal: intentText, domain: 'general', mode: 'EXECUTE' },
    })

    const now = new Date().toISOString()
    await supabase
      .from('delegation_intakes')
      .update({
        status: 'approved',
        approved_at: now,
        goal_id: goalId,
        run_id: runId,
      })
      .eq('id', params.id)

    return NextResponse.json({ status: 'approved', goalId, runId })
  } catch (e: any) {
    return NextResponse.json({ error: e.message || 'Failed to start execution' }, { status: 500 })
  }
}
