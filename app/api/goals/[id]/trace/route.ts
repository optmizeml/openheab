export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { buildStepBecauseLine } from '@/lib/executeos/step-because'
import { getRunSelectedAction } from '@/lib/executeos/run-metadata'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

/**
 * Run Trace (Phase 12): user-safe debug view for a goal/run.
 * Returns: status, steps, last error (message only), what it needs from user.
 * Never reveals secrets.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const goalId = params.id
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { data: goal } = await supabase
      .from('goals')
      .select('id, status, intent_text')
      .eq('id', goalId)
      .eq('user_id', user.id)
      .single()

    if (!goal) {
      return NextResponse.json({ error: 'Goal not found' }, { status: 404 })
    }

    const { data: run } = await supabase
      .from('execution_runs')
      .select('id, status, execution_plan, metadata')
      .eq('goal_id', goalId)
      .order('created_at', { ascending: false })
      .limit(1)
      .single()

    const steps = Array.isArray(run?.execution_plan) ? run.execution_plan.map((s: any) => ({
      id: s.id,
      description: typeof s.description === 'string' ? s.description : s.title || '',
      status: s.status || 'pending',
    })) : []

    const { data: events } = await supabase
      .from('execution_events')
      .select('kind, message, data, ts')
      .eq('goal_id', goalId)
      .order('ts', { ascending: false })
      .limit(50)

    let lastError: string | null = null
    const errorEvent = (events || []).find((e: any) => e.kind === 'error' || (e.data && e.data.error))
    if (errorEvent) {
      const msg = errorEvent.data?.error?.message || errorEvent.message
      if (typeof msg === 'string' && !msg.match(/token|password|secret|key/i)) lastError = msg
    }

    const needsYouEvent = (events || []).find((e: any) => e.kind === 'needs_approval' || e.kind === 'needs_input' || (e.data && e.data.needsFromUser))
    const needsFromUser = needsYouEvent?.message || needsYouEvent?.data?.needsFromUser || (goal.status === 'paused' ? 'Waiting on you' : null)

    const proofAnchors = (events || [])
      .filter((e: any) => e.kind === 'proof' || (e.data && e.data.proofId))
      .map((e: any) => ({ id: e.data?.proofId || e.data?.id, kind: e.kind }))

    // Last step contract (no secrets): id, title, type, preconditions, requiredProof only
    const stepContractEvent = (events || []).find((e: any) => e.kind === 'step_contract' || e.data?.contract)
    const lastStepContract = stepContractEvent?.data?.contract
      ? {
          id: stepContractEvent.data.contract.id,
          title: stepContractEvent.data.contract.title,
          type: stepContractEvent.data.contract.type,
          preconditions: Array.isArray(stepContractEvent.data.contract.preconditions)
            ? stepContractEvent.data.contract.preconditions
            : [],
          requiredProof: Array.isArray(stepContractEvent.data.contract.requiredProof)
            ? stepContractEvent.data.contract.requiredProof.map((p: any) => ({ type: p.type, description: p.description }))
            : [],
        }
      : null

    const stepTitle = lastStepContract?.title ?? steps[0]?.description ?? null
    const stepBecause = buildStepBecauseLine(goal.intent_text ?? null, stepTitle)

    const runMeta = (run as { metadata?: unknown } | null)?.metadata ?? null
    const selectedAction = getRunSelectedAction(runMeta)
    const intentReceipt = (runMeta && typeof runMeta === 'object' && (runMeta as Record<string, unknown>).intentReceipt) ? (runMeta as Record<string, unknown>).intentReceipt : null
    const runIntentText = (runMeta && typeof runMeta === 'object' && typeof (runMeta as Record<string, unknown>).intentText === 'string') ? (runMeta as Record<string, unknown>).intentText : null

    return NextResponse.json({
      ok: true,
      goalId,
      runId: run?.id ?? null,
      status: run?.status ?? goal.status,
      steps,
      lastError,
      needsFromUser,
      proofAnchors: proofAnchors.slice(0, 10),
      intentText: runIntentText ?? goal.intent_text,
      lastStepContract,
      stepBecause: stepBecause || undefined,
      selectedAction,
      intentReceipt,
    })
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to load trace' }, { status: 500 })
  }
}
