/**
 * OPEN_WORLD browser execution: first-class run with proof and NEEDS_YOU pause.
 * Never marks step "completed" without proof; CAPTCHA/2FA/payment → pause and resume.
 */

import { createClient } from '@/lib/supabase/server'
import type { BrowserStep3 } from './operators/browser-operator-3'
import { buildBrowserProofAnchors, hasMinimumBrowserProof, toProofAnchorRecord } from './browser-proof'
import { getOperationalProfile } from '@/lib/profile/get-profile'
import type { BrowserProofAnchor } from './browser-proof'
import { buildBrowserPlan } from '@/lib/browser/plan/browser-plan'
import { addBreadcrumb } from '@/lib/utils/sentry-integration'

export interface BrowserRunResult {
  success: boolean
  needsYou?: boolean
  reason?: string
  instructions?: string[]
  taskId?: string
  proofAnchors?: Array<{ type: string; value: string; timestamp: string; description: string }>
  error?: string
}

export interface RunOpenWorldBrowserParams {
  goalId: string
  runId: string
  stepId: string
  userId: string
  taskDescription: string
  /** If present, use these steps instead of building from taskDescription */
  browserPlan?: BrowserStep3[]
  emitEvent: (runId: string, goalId: string, event: { kind: string; message: string; data?: Record<string, unknown> }, userId: string) => Promise<void>
}

/**
 * Run OPEN_WORLD step via browser operator. Returns success+proof or needsYou (CAPTCHA/2FA/pair_browser).
 */
export async function runOpenWorldBrowser(params: RunOpenWorldBrowserParams): Promise<BrowserRunResult> {
  const { goalId, runId, stepId, userId, taskDescription, emitEvent } = params
  const supabase = await createClient()

  const identity = await (await import('@/lib/executeos/identity/vault')).getDefaultIdentity(userId)
  const pairBrowserCta = 'Pair your browser: Open Settings → Connectors → Browser, then pair the extension.'
  if (!identity) {
    addBreadcrumb('browser: needs_you pair_browser (no identity)', 'browser', 'info', { runId, goalId })
    return {
      success: false,
      needsYou: true,
      reason: 'pair_browser',
      instructions: [pairBrowserCta],
    }
  }

  const { data: session } = await supabase
    .from('browser_sessions')
    .select('id, device_id')
    .eq('identity_id', identity.id)
    .eq('status', 'paired')
    .order('last_seen_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (!session) {
    addBreadcrumb('browser: needs_you pair_browser (session not paired)', 'browser', 'info', { runId, goalId })
    return {
      success: false,
      needsYou: true,
      reason: 'pair_browser',
      instructions: [pairBrowserCta],
    }
  }

  const taskId = crypto.randomUUID()
  await supabase.from('browser_tasks').insert({
    id: taskId,
    identity_id: identity.id,
    browser_session_id: session.id,
    url: extractFirstUrl(taskDescription) || 'about:blank',
    steps: [],
    requires_approval: false,
    status: 'pending',
    idempotency_key: `open-world-${runId}-${stepId}-${Date.now()}`,
  })

  addBreadcrumb('browser_started', 'browser', 'info', { runId, goalId, taskId })
  await emitEvent(runId, goalId, {
    kind: 'info',
    message: 'Starting browser execution.',
    data: { step_id: stepId, stepId, browser_started: true, taskId },
  }, userId)

  const { ensureIntrospection } = await import('@/lib/executeos/browser-introspect-runner')
  const introResult = await ensureIntrospection({
    userId: params.userId,
    browserTaskId: taskId,
    runId,
    url: extractFirstUrl(params.taskDescription) || undefined,
    emitEvent: (ev) => emitEvent(runId, goalId, ev, userId),
  })
  if (introResult.needsYou === 'pair_browser') {
    return {
      success: false,
      needsYou: true,
      reason: 'pair_browser',
      instructions: [pairBrowserCta],
    }
  }
  if (introResult.needsYou === 'human_takeover') {
    await emitEvent(runId, goalId, {
      kind: 'user_input_requested',
      message: introResult.reason ?? 'Open the page in your paired browser so I can see the form.',
      data: { reason: 'human_takeover', instructions: [introResult.reason ?? 'Open the page in your browser, then click Continue.'] },
    }, userId)
    return {
      success: false,
      needsYou: true,
      reason: 'human_takeover',
      instructions: [introResult.reason ?? 'Open the page in your paired browser, then click Continue.'],
    }
  }
  const steps =
    params.browserPlan?.length
      ? params.browserPlan
      : buildBrowserPlan(params.taskDescription, { goalIntent: undefined, introspection: introResult.introspection ?? undefined })
  const { executeBrowserTask3 } = await import('./operators/browser-operator-3')

  let result: Awaited<ReturnType<typeof executeBrowserTask3>>
  try {
    result = await executeBrowserTask3(
      {
        identityId: identity.id,
        taskId,
        runId,
        goalId,
        userId,
        maxRetries: 2,
        introspection: introResult.introspection ?? null,
      },
      steps
    )
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Browser execution failed.',
      needsYou: true,
      reason: 'other',
      instructions: ['Something went wrong in the browser.', 'You can try again or complete the step manually.'],
    }
  }

  if (result.captchaSteps && result.captchaSteps.length > 0) {
    const captcha = result.captchaSteps[0].captcha
    const reason = captcha?.type === '2FA' ? '2FA' : 'CAPTCHA'
    addBreadcrumb('browser: needs_you', 'browser', 'info', { runId, goalId, reason })
    await emitEvent(runId, goalId, {
      kind: 'user_input_requested',
      message: `Needs you: ${reason}. Complete in your browser and click Continue.`,
      data: {
        step_id: stepId,
        stepId,
        reason,
        instructions: captcha?.instructions || ['Complete the verification, then click Continue.'],
        taskId,
        runId,
      },
    }, userId)
    return {
      success: false,
      needsYou: true,
      reason,
      instructions: captcha?.instructions || ['Complete the verification, then click Continue.'],
      taskId,
    }
  }

  if (!result.success) {
    return {
      success: false,
      error: result.errors?.[0]?.error || 'Browser step failed.',
      needsYou: result.humanTakeoverSteps?.length ? true : false,
      reason: result.humanTakeoverSteps?.length ? 'human_takeover' : undefined,
      instructions: result.humanTakeoverSteps?.length ? ['Complete the step in your browser, then click Continue.'] : undefined,
      taskId,
    }
  }

  const anchors: BrowserProofAnchor[] = buildBrowserProofAnchors(result.proof)
  const profile = await getOperationalProfile(userId)
  const strictProof = profile.default_proof_level === 'strict'
  if (!hasMinimumBrowserProof(anchors, strictProof)) {
    return {
      success: false,
      error: strictProof
        ? 'Strict proof required: url, screenshot, and dom snapshot are needed.'
        : 'Proof required but not provided (missing url or screenshot/dom).',
      taskId,
    }
  }

  addBreadcrumb('browser_completed_with_proof', 'browser', 'info', { runId, goalId, taskId, proofAnchorCount: anchors.length })
  await emitEvent(runId, goalId, {
    kind: 'info',
    message: 'Browser step completed with proof.',
    data: { step_id: stepId, stepId, browser_completed: true, taskId, proofAnchors: anchors.map(toProofAnchorRecord) },
  }, userId)

  return {
    success: true,
    proofAnchors: anchors.map(toProofAnchorRecord),
  }
}

function extractFirstUrl(text: string): string | null {
  const m = text.match(/(https?:\/\/[^\s]+)/i) || text.match(/(www\.[^\s]+)/i)
  if (m) {
    let u = m[1]
    if (!u.startsWith('http')) u = `https://${u}`
    try {
      new URL(u)
      return u
    } catch {
      return null
    }
  }
  return null
}

