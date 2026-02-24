/**
 * ExecutionOS v3.4 — Create goal from text. Inactive goal + child intents + one approval.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { compileGoal } from '@/lib/goals/goal-compiler'
import { createGoalWithIntents } from '@/lib/goals/goal-activation'
import { computeSubjectHash } from '@/lib/coordination/subject-hash'
import { createApprovalRequest } from '@/lib/operator/approvals'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const body = await request.json().catch(() => ({})) as { text?: string }
    const text = typeof body.text === 'string' ? body.text.trim() : ''
    if (!text) return NextResponse.json({ error: 'text required' }, { status: 400 })

    const { data: member } = await supabase
      .from('organization_members')
      .select('organization_id')
      .eq('user_id', user.id)
      .limit(1)
      .maybeSingle()
    const organizationId = (member as { organization_id?: string } | null)?.organization_id
    if (!organizationId) return NextResponse.json({ error: 'No organization' }, { status: 403 })

    const service = createServiceClient()
    const compiled = compileGoal(text)
    const { goal_id, intent_ids } = await createGoalWithIntents(service, organizationId, compiled, text)

    const { id: approvalId } = await createApprovalRequest(service, {
      organization_id: organizationId,
      intent_id: null,
      subject_type: 'goal',
      subject_fingerprint: goal_id,
      subject_hash: computeSubjectHash('goal', goal_id),
      approval_type: 'confirm_once',
      requested_action_family: 'allow_goal',
      reason_code: 'allow_goal',
      reason_statement: 'Allow Operator to maintain this goal.',
      explanation: { what: 'Goal and child intents will run once approved.', goal_id, responsibility: 'User' },
    })

    return NextResponse.json({
      goal_id,
      intent_ids,
      approval_id: approvalId,
      message: 'Approve in Action required to allow operator.',
    })
  } catch (e) {
    console.error('[OperatorGoal]', e)
    return NextResponse.json({ error: 'Goal creation failed' }, { status: 500 })
  }
}
