/**
 * Resume execution after NEEDS_YOU (CAPTCHA/2FA/pair_browser).
 * Loads checkpoint, checks browser task status, marks step completed with proof if done,
 * then continues the step loop so the run can finish.
 */

import { createClient } from '@/lib/supabase/server'
import { buildBrowserProofAnchors, hasMinimumBrowserProof, toProofAnchorRecord } from './browser-proof'
import type { BrowserProofAnchor } from './browser-proof'
import { saveCheckpoint } from './execution-checkpoint'
import { emitEvent } from './engine'
import type { PlanStepCanonical } from './types/canonical'
import { addBreadcrumb } from '@/lib/utils/sentry-integration'

export type ResumeRunOutcome =
  | { status: 'continued'; runId: string; goalId: string }
  | { status: 'still_waiting'; runId: string; goalId: string; message: string }
  | { status: 'task_failed'; runId: string; goalId: string; reason: string; recovery?: string }
  | { status: 'no_resume_needed'; runId: string }
  | { status: 'error'; runId: string; error: string }

/**
 * Load run metadata and check for paused browser step. If browser task completed with proof,
 * mark step completed and trigger continue. Otherwise emit appropriate event and return outcome.
 */
export async function resumeRun(runId: string, userId: string): Promise<ResumeRunOutcome> {
  const supabase = await createClient()

  const { data: run, error: runErr } = await supabase
    .from('execution_runs')
    .select('id, goal_id, status, metadata, execution_plan')
    .eq('id', runId)
    .single()

  if (runErr || !run) {
    return { status: 'error', runId, error: runErr?.message || 'Run not found' }
  }

  const goalId = run.goal_id as string
  const metadata = (run.metadata || {}) as Record<string, unknown>
  const pausedStep = metadata.pausedStep as string | undefined
  const browserTaskId = metadata.browserTaskId as string | undefined

  // Connector resume: paused for AUTHENTICATION (connector), no browser task — clear wait and continue pipeline
  if (pausedStep && !browserTaskId) {
    const newMeta = { ...metadata }
    delete newMeta.pausedStep
    delete newMeta.pausedAt
    await supabase.from('run_waits').delete().eq('run_id', runId).eq('user_id', userId)
    await supabase
      .from('execution_runs')
      .update({ metadata: newMeta, status: 'running' })
      .eq('id', runId)
    await supabase.from('goals').update({ status: 'running' }).eq('id', goalId)
    addBreadcrumb('resumeRun: connector resumed, continuing pipeline', 'resume', 'info', { runId, goalId })
    await emitEvent(runId, goalId, {
      kind: 'info',
      message: 'Connection ready. Continuing run.',
      data: { step_id: pausedStep, stepId: pausedStep, connector_resumed: true },
    }, userId)
    const planSteps = (run.execution_plan || []) as PlanStepCanonical[]
    if (planSteps.length > 0) {
      const { executeGoalPipelineResume } = await import('./engine')
      await executeGoalPipelineResume(goalId, runId, userId, supabase, planSteps)
    }
    return { status: 'continued', runId, goalId }
  }

  if (!pausedStep || !browserTaskId) {
    addBreadcrumb('resumeRun: no paused step or browserTaskId', 'resume', 'info', { runId })
    return { status: 'no_resume_needed', runId }
  }

  const { data: task, error: taskErr } = await supabase
    .from('browser_tasks')
    .select('id, status, proof_json, result_json, error_message')
    .eq('id', browserTaskId)
    .single()

  if (taskErr || !task) {
    return { status: 'error', runId, error: taskErr?.message || 'Browser task not found' }
  }

  const taskStatus = task.status as string

  if (taskStatus === 'completed') {
    const proofJson = (task.proof_json || {}) as {
      screenshots?: string[]
      finalUrl?: string
      finalTitle?: string
      domSnapshots?: string[]
    }
    const anchors: BrowserProofAnchor[] = buildBrowserProofAnchors(proofJson)
    if (!hasMinimumBrowserProof(anchors)) {
      await emitEvent(runId, goalId, {
        kind: 'info',
        message: 'Browser task completed but proof is missing. Run needs verification.',
        data: { step_id: pausedStep, stepId: pausedStep, browser_completed_without_proof: true },
      }, userId)
      return {
        status: 'task_failed',
        runId,
        goalId,
        reason: 'Proof required but not provided',
        recovery: 'Complete the step in your browser and ensure the page shows success, then try again.',
      }
    }

    const proofAnchors = anchors.map(toProofAnchorRecord)
    addBreadcrumb('resumeRun: browser task completed with proof', 'resume', 'info', { runId, goalId, stepId: pausedStep, proofAnchorCount: proofAnchors.length })
    await saveCheckpoint(runId, goalId, pausedStep, 'completed', { method: 'browser', proof: task.result_json }, proofAnchors)

    const newMeta = { ...metadata }
    delete newMeta.pausedStep
    delete newMeta.pausedAt
    delete newMeta.browserTaskId
    await supabase
      .from('execution_runs')
      .update({ metadata: newMeta, status: 'running' })
      .eq('id', runId)

    await supabase.from('goals').update({ status: 'running' }).eq('id', goalId)

    await emitEvent(runId, goalId, {
      kind: 'info',
      message: 'Browser step completed with proof. Continuing run.',
      data: {
        step_id: pausedStep,
        stepId: pausedStep,
        browser_completed_with_proof: true,
        taskId: browserTaskId,
        proofAnchors,
      },
    }, userId)

    const planSteps = (run.execution_plan || []) as PlanStepCanonical[]
    if (planSteps.length > 0) {
      const { executeGoalPipelineResume } = await import('./engine')
      await executeGoalPipelineResume(goalId, runId, userId, supabase, planSteps)
    }

    return { status: 'continued', runId, goalId }
  }

  if (taskStatus === 'pending' || taskStatus === 'executing' || taskStatus === 'awaiting_approval' || taskStatus === 'approved') {
    addBreadcrumb('resumeRun: still waiting for browser task', 'resume', 'info', { runId, goalId, taskStatus })
    await emitEvent(runId, goalId, {
      kind: 'info',
      message: 'Still waiting for browser task. Complete the step in your browser and click Continue when done.',
      data: { step_id: pausedStep, stepId: pausedStep, browser_waiting: true, taskId: browserTaskId },
    }, userId)
    return { status: 'still_waiting', runId, goalId, message: 'Browser task not yet completed.' }
  }

  if (taskStatus === 'failed' || taskStatus === 'cancelled') {
    addBreadcrumb('resumeRun: browser task failed or cancelled', 'resume', 'warning', { runId, goalId, taskStatus })
    const errMsg = (task.error_message as string) || taskStatus
    await emitEvent(runId, goalId, {
      kind: 'warning',
      message: `Browser task ${taskStatus}: ${errMsg}`,
      data: { step_id: pausedStep, stepId: pausedStep, taskId: browserTaskId, reason: taskStatus },
    }, userId)
    return {
      status: 'task_failed',
      runId,
      goalId,
      reason: errMsg,
      recovery: 'You can complete the step manually in your browser, then click Continue.',
    }
  }

  return { status: 'still_waiting', runId, goalId, message: `Task status: ${taskStatus}` }
}

