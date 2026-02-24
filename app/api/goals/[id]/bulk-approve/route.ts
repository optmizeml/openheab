export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { generateBulkPreview } from '@/lib/executeos/action-preview'
import { emitEvent } from '@/lib/executeos/engine'
import { canExecuteEmail, canExecuteAction } from '@/lib/executeos/plans'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

/**
 * Bulk approve multiple steps
 * Phase 3: Approve multiple steps at once with safeguards
 */
export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const goalId = params.id
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { stepIds } = await req.json()

  if (!Array.isArray(stepIds) || stepIds.length === 0) {
    return NextResponse.json({ error: 'stepIds array is required' }, { status: 400 })
  }

  // Get goal
  const { data: goal } = await supabase
    .from('goals')
    .select('user_id, status')
    .eq('id', goalId)
    .single()

  if (!goal || goal.user_id !== user.id) {
    return NextResponse.json({ error: 'Goal not found or unauthorized' }, { status: 404 })
  }

  // Get execution run
  const { data: run } = await supabase
    .from('execution_runs')
    .select('id, execution_plan, metadata')
    .eq('goal_id', goalId)
    .order('created_at', { ascending: false })
    .limit(1)
    .single()

  if (!run) {
    return NextResponse.json({ error: 'Execution run not found' }, { status: 404 })
  }

  // Generate bulk preview
  const bulkPreview = await generateBulkPreview(stepIds, goalId, run.id, user.id)

  if (!bulkPreview.canBulkApprove) {
    return NextResponse.json(
      { error: bulkPreview.reason || 'Cannot bulk approve these steps' },
      { status: 400 }
    )
  }

  // Check caps before bulk approving
  const plan = run.execution_plan as any[]
  const steps = plan.filter((s: any) => stepIds.includes(s.id))

  let emailCount = 0
  let execCount = 0

  for (const step of steps) {
    for (const capability of step.requiredCapabilities) {
      if (capability === 'email.send') {
        emailCount++
      } else if (capability !== 'email.draft' && capability !== 'content.generate' && capability !== 'data.parse') {
        execCount++
      }
    }
  }

  // Check email cap
  if (emailCount > 0) {
    const emailCheck = await canExecuteEmail(user.id)
    if (!emailCheck.allowed || (emailCheck.current.emailCount + emailCount) > emailCheck.plan.dailyEmailCap) {
      return NextResponse.json(
        { error: `Bulk approval would exceed daily email cap. ${emailCheck.current.emailCount + emailCount}/${emailCheck.plan.dailyEmailCap}` },
        { status: 400 }
      )
    }
  }

  // Check exec cap
  if (execCount > 0) {
    const execCheck = await canExecuteAction(user.id)
    if (!execCheck.allowed || (execCheck.current.execCount + execCount) > execCheck.plan.dailyExecCap) {
      return NextResponse.json(
        { error: `Bulk approval would exceed daily execution cap. ${execCheck.current.execCount + execCount}/${execCheck.plan.dailyExecCap}` },
        { status: 400 }
      )
    }
  }

  // PHASE 6: EXECUTION GOVERNOR - Check Governor for each step before bulk approval
  const { evaluateExecutionRequest, isSideEffectCapability } = await import('@/lib/executeos/execution-governor')
  const { toCanonicalRouterOutput } = await import('@/lib/executeos/types/adapters')
  
  const routerOutput = run.metadata?.routerOutput
  const canonicalRouterOutput = routerOutput
    ? toCanonicalRouterOutput(routerOutput)
    : toCanonicalRouterOutput({
        mode: 'EXECUTE',
        domain: 'other',
        confidence: { score: 1, reasons: [] },
        reasoning: { short: 'Fixed goal execution' },
      })
  
  const intentText = run.metadata?.intentText || run.metadata?.input_json?.intentText || ''
  
  // Check each step with Governor
  const governorBlocked: Array<{ stepId: string; reason: string }> = []
  for (const step of steps) {
    for (const capability of step.requiredCapabilities || []) {
      if (isSideEffectCapability(capability)) {
        const execCtx = {
          intentText,
          routerOutput: canonicalRouterOutput,
          capability,
          inputs: step.inputs || step.params || {},
          goalId,
          runId: run.id,
          userId: user.id,
        }
        
        const evaluation = await evaluateExecutionRequest(execCtx)
        
        if (!evaluation.allowExecution) {
          governorBlocked.push({
            stepId: step.id,
            reason: evaluation.reason || 'Execution blocked by Execution Governor',
          })
        }
      }
    }
  }
  
  if (governorBlocked.length > 0) {
    return NextResponse.json(
      { 
        error: 'Some steps are blocked by Execution Governor',
        blockedSteps: governorBlocked,
      },
      { status: 400 }
    )
  }

  // Approve all steps
  const approved: string[] = []
  const failed: Array<{ stepId: string; error: string }> = []

  for (const stepId of stepIds) {
    try {
      // Emit approval event
      await emitEvent(run.id, goalId, {
        kind: 'execution_resumed',
        message: `Step ${stepId} approved (bulk)`,
        data: { stepId, bulk: true },
      })
      approved.push(stepId)
    } catch (error: any) {
      failed.push({ stepId, error: error.message })
    }
  }

  // Update run metadata
  await supabase
    .from('execution_runs')
    .update({
      metadata: {
        ...(run.metadata || {}),
        approvedSteps: [...((run.metadata as any)?.approvedSteps || []), ...approved],
      },
    })
    .eq('id', run.id)

  // Resume goal if paused
  if (goal.status === 'paused') {
    await supabase
      .from('goals')
      .update({ status: 'running' })
      .eq('id', goalId)
  }

  return NextResponse.json({
    success: true,
    approved: approved.length,
    failed: failed.length,
    failedSteps: failed,
  })
}
