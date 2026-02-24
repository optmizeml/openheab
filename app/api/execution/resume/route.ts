export const dynamic = 'force-dynamic'
/**
 * POST /api/execution/resume
 * Resume execution after "Needs you" (CAPTCHA, 2FA, confirm payment).
 * Idempotent: same Idempotency-Key returns same response without double-resume.
 * Body: { runId: string, taskId?: string }
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { emitEvent } from '@/lib/executeos/engine'
import { requireAuth } from '@/lib/api-utils/auth'
import { checkRateLimit } from '@/lib/api-utils/rate-limit'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

const RESUME_IDEMPOTENCY_WINDOW_MS = 120_000 // 2 min
const RESUME_RATE_LIMIT = { maxRequests: 30, windowMs: 60 * 1000 } // 30/minute

export async function POST(request: NextRequest) {
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  const rateLimit = checkRateLimit(userId, '/api/execution/resume', RESUME_RATE_LIMIT)
  if (!rateLimit.allowed) {
    return NextResponse.json(
      {
        error: 'Too many resume attempts. Wait a moment and try again.',
        requestId: crypto.randomUUID(),
        retryAfter: Math.ceil((rateLimit.resetAt - Date.now()) / 1000),
      },
      { status: 429, headers: { 'Retry-After': String(Math.ceil((rateLimit.resetAt - Date.now()) / 1000)) } }
    )
  }

  const idempotencyKey = request.headers.get('Idempotency-Key') || undefined

  let body: { runId?: string; threadId?: string; taskId?: string; intentEnvelope?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  const runId = body.runId ?? body.threadId
  if (!runId) {
    return NextResponse.json({ error: 'runId or threadId required' }, { status: 400 })
  }

  const { isIntentEnvelope } = await import('@/lib/executeos/intent-envelope')
  const envelope = body.intentEnvelope
  if (envelope && isIntentEnvelope(envelope) && envelope.source !== 'resume_button') {
    return NextResponse.json(
      { error: 'Resume requires intentEnvelope with source resume_button', code: 'INVALID_SOURCE' },
      { status: 400 }
    )
  }

  const supabase = await createClient()

  const keyToUse = idempotencyKey || `resume-${runId}`
  if (keyToUse) {
    const { data: existing } = await supabase
      .from('idempotency_keys')
      .select('result, created_at')
      .eq('user_id', userId)
      .eq('idempotency_key', keyToUse)
      .eq('operation', 'execution_resume')
      .maybeSingle()
    if (existing?.result && existing?.created_at) {
      const age = Date.now() - new Date(existing.created_at).getTime()
      if (age <= RESUME_IDEMPOTENCY_WINDOW_MS) {
        return NextResponse.json(existing.result as Record<string, unknown>)
      }
    }
  }

  const { data: run, error: runError } = await supabase
    .from('execution_runs')
    .select('id, goal_id, status')
    .eq('id', runId)
    .maybeSingle()

  if (runError || !run) {
    return NextResponse.json({ error: 'Run not found' }, { status: 404 })
  }

  const { data: goal } = await supabase
    .from('goals')
    .select('user_id')
    .eq('id', run.goal_id)
    .single()

  if (!goal || goal.user_id !== userId) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  if (run.status !== 'paused' && run.status !== 'running') {
    return NextResponse.json(
      { error: 'NOT_RESUMABLE: run is not in a resumable state', code: 'NOT_RESUMABLE', currentStatus: run.status },
      { status: 409 }
    )
  }

  if (envelope && isIntentEnvelope(envelope)) {
    try {
      const { persistIntentEnvelope } = await import('@/lib/executeos/persist-intent')
      await persistIntentEnvelope(supabase, userId, envelope, { goalId: run.goal_id, runId: run.id })
    } catch {
      // best-effort
    }
  }

  if (body.taskId) {
    const { data: task } = await supabase
      .from('browser_tasks')
      .select('id, identity_id')
      .eq('id', body.taskId)
      .eq('status', 'awaiting_approval')
      .maybeSingle()

    if (task) {
      const { data: ident } = await supabase
        .from('identities')
        .select('user_id')
        .eq('id', task.identity_id)
        .single()
      if (ident?.user_id === userId) {
        await supabase
          .from('browser_tasks')
          .update({
            status: 'approved',
            approved_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          })
          .eq('id', body.taskId)
      }
    }
  }

  await supabase
    .from('execution_runs')
    .update({ status: 'running' })
    .eq('id', runId)

  await emitEvent(runId, run.goal_id, {
    kind: 'execution_resumed',
    message: 'Execution resumed after user action',
    data: {
      reason: 'user_continued',
      resumed_at: new Date().toISOString(),
      taskId: body.taskId ?? undefined,
      browser_resumed: true,
    },
  }, userId)

  // Resume execution engine: check browser task, mark step completed with proof if done, continue step loop
  const { resumeRun } = await import('@/lib/executeos/resume-run')
  const outcome = await resumeRun(runId, userId)

  const responseBody =
    outcome.status === 'continued'
      ? { ok: true, runId, goalId: run.goal_id, status: 'resuming', message: 'Resumed. Run is continuing.' }
      : outcome.status === 'still_waiting'
      ? { ok: true, runId, goalId: run.goal_id, status: 'resuming', message: outcome.message ?? 'Still waiting for browser. Click Continue when done.' }
      : outcome.status === 'task_failed'
      ? { ok: true, runId, goalId: run.goal_id, status: 'paused', message: outcome.reason, recovery: outcome.recovery }
      : outcome.status === 'no_resume_needed'
      ? { ok: true, runId, goalId: run.goal_id, message: 'Resumed.' }
      : { ok: true, runId, goalId: run.goal_id, status: 'resuming', message: 'Resumed. You can continue in the browser.' }

  if (keyToUse) {
    await supabase.from('idempotency_keys').insert({
      user_id: userId,
      idempotency_key: keyToUse,
      operation: 'execution_resume',
      result: responseBody,
    })
    // Ignore duplicate key (race); response already sent
  }

  return NextResponse.json(responseBody)
}
