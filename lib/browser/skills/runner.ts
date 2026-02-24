/**
 * Skill Runner — production execution of web skills with proof anchors.
 * runSkill({ skillId, params, page, ctx }) with retries, timeouts, screenshot per step.
 * Returns SkillResult with proofAnchors and nextActionNeeded (CAPTCHA/2FA).
 */

import type { SkillId } from './types'
import type { SkillProofAnchor, SkillResult } from './types'
import type { SkillRecipeStep } from './skill-recorder'

const DEFAULT_STEP_TIMEOUT_MS = 15000
const DEFAULT_MAX_RETRIES = 2
const RETRY_JITTER_MS = 300

export interface SkillPageAdapter {
  goto(url: string): Promise<{ url: string; title: string }>
  screenshot(): Promise<string>
  url(): string
  title(): string
  click(selector: string): Promise<void>
  fill(selector: string, value: string): Promise<void>
  waitForTimeout(ms: number): Promise<void>
  /** Detect CAPTCHA/2FA; return reason if present */
  detectNeedsUser?(): Promise<{ needsUser: boolean; reason?: 'CAPTCHA' | '2FA' | 'confirm_payment' }>
  /** Abort signal for STOP ALL */
  aborted?(): boolean
}

export interface SkillRunParams {
  url?: string
  [key: string]: unknown
}

export interface SkillRunContext {
  runId?: string
  goalId?: string
  userId?: string
  /** When true, runner should stop after current step (STOP ALL) */
  stopRequested?: () => boolean
}

export interface SkillRunOptions {
  skillId: SkillId
  params: SkillRunParams
  page: SkillPageAdapter
  ctx?: SkillRunContext
  steps?: SkillRecipeStep[]
  timeoutMs?: number
  maxRetries?: number
}

/**
 * Execute a skill: run steps with retries, timeouts, screenshot proof per step.
 * On CAPTCHA/2FA, returns success: false, nextActionNeeded: { reason, instructions }.
 * On STOP ALL (stopRequested()), returns early with last screenshot and reason.
 */
export async function runSkill(options: SkillRunOptions): Promise<SkillResult & { nextActionNeeded?: { reason: string; instructions: string[] } }> {
  const {
    skillId,
    params,
    page,
    ctx = {},
    steps = getDefaultStepsForSkill(skillId, params),
    timeoutMs = DEFAULT_STEP_TIMEOUT_MS,
    maxRetries = DEFAULT_MAX_RETRIES,
  } = options

  const proofAnchors: SkillProofAnchor[] = []
  let lastScreenshot: string | undefined
  let lastUrl = params.url || ''
  let lastError: string | undefined

  const stopRequested = () => ctx.stopRequested?.() ?? false

  for (let stepIndex = 0; stepIndex < steps.length; stepIndex++) {
    if (stopRequested()) {
      if (lastScreenshot) proofAnchors.push({ type: 'screenshot', value: lastScreenshot, label: 'Last step (stopped)' })
      proofAnchors.push({ type: 'url', value: lastUrl || page.url(), label: 'URL at stop' })
      return {
        success: false,
        proofAnchors,
        error: 'Execution stopped by user (STOP ALL)',
        metadata: { stepIndex, stopped: true },
      }
    }

    const step = steps[stepIndex]
    let stepSuccess = false
    let retries = 0

    while (retries <= maxRetries && !stepSuccess) {
      try {
        if (step.type === 'navigate' && step.url) {
          const result = await Promise.race([
            page.goto(step.url),
            new Promise<never>((_, rej) => setTimeout(() => rej(new Error('Navigation timeout')), timeoutMs)),
          ])
          lastUrl = result.url
        } else if (step.type === 'click' && step.selector) {
          await page.click(step.selector)
        } else if (step.type === 'fill' && step.selector && step.value) {
          await page.fill(step.selector, step.value)
        } else if (step.type === 'wait') {
          await page.waitForTimeout(step.value ? parseInt(String(step.value), 10) || 1000 : 1000)
        }

        const screenshot = await page.screenshot()
        lastScreenshot = screenshot
        proofAnchors.push({ type: 'screenshot', value: screenshot, label: `Step ${stepIndex + 1}` })
        proofAnchors.push({ type: 'url', value: page.url(), label: 'URL' })
        proofAnchors.push({ type: 'receipt', value: JSON.stringify({ timestamp: new Date().toISOString(), step: step.type }), label: 'Timestamp' })
        lastUrl = page.url()
        stepSuccess = true
      } catch (err: unknown) {
        lastError = err instanceof Error ? err.message : String(err)
        if (page.detectNeedsUser) {
          const need = await page.detectNeedsUser()
          if (need.needsUser) {
            if (lastScreenshot) proofAnchors.push({ type: 'screenshot', value: lastScreenshot, label: 'Before user action' })
            return {
              success: false,
              proofAnchors,
              error: lastError,
              metadata: { stepIndex },
              nextActionNeeded: {
                reason: need.reason || 'CAPTCHA',
                instructions: ['Complete the required verification in the browser.', 'Click "Continue" when done.'],
              },
            }
          }
        }
        if (retries >= maxRetries) break
        retries++
        await page.waitForTimeout(RETRY_JITTER_MS + Math.random() * 200)
      }
    }

    if (!stepSuccess) {
      if (lastScreenshot) proofAnchors.push({ type: 'screenshot', value: lastScreenshot, label: 'Last step (failure)' })
      proofAnchors.push({ type: 'url', value: lastUrl || page.url(), label: 'URL' })
      return {
        success: false,
        proofAnchors,
        error: lastError || 'Step failed',
        metadata: { stepIndex, retries },
      }
    }
  }

  const finalUrl = page.url()
  const finalScreenshot = await page.screenshot().catch(() => lastScreenshot)
  if (finalScreenshot) proofAnchors.push({ type: 'screenshot', value: finalScreenshot, label: 'Final' })
  proofAnchors.push({ type: 'url', value: finalUrl, label: 'Final URL' })
  return {
    success: true,
    proofAnchors,
    metadata: { finalUrl, stepCount: steps.length },
  }
}

function getDefaultStepsForSkill(skillId: SkillId, params: SkillRunParams): SkillRecipeStep[] {
  const url = params.url as string | undefined
  if (skillId === 'login' && url) {
    return [{ type: 'navigate', url }, { type: 'fill', selector: 'input[type="email"]', value: (params.email as string) || '' }, { type: 'fill', selector: 'input[type="password"]', value: (params.password as string) || '' }, { type: 'click', selector: 'button[type="submit"]' }, { type: 'wait' }]
  }
  if (skillId === 'search' && url) {
    return [{ type: 'navigate', url }, { type: 'fill', selector: 'input[name="q"], input[type="search"]', value: (params.q as string) || '' }, { type: 'click', selector: 'button[type="submit"], input[type="submit"]' }, { type: 'wait' }]
  }
  if (skillId === 'fillForm' && url) {
    return [{ type: 'navigate', url }, { type: 'wait' }]
  }
  if (url) return [{ type: 'navigate', url }, { type: 'wait' }]
  return []
}
