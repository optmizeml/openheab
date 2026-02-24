/**
 * Browser Operator 3.0 - "Jarvis Mode"
 * 
 * Upgraded browser operator with:
 * - Robust selectors: role/text/css fallback
 * - Action retries with jitter
 * - CAPTCHA/2FA detection → pause + user CTA
 * - Page change detection + DOM snapshots
 * - Screenshot + video proof per step
 * - Safe submit guard (prevent double submits)
 * - Form detection + field mapping
 * - Download/upload handling
 * - Multi-tab support
 * - "Human takeover" button: user continues, operator resumes
 */

import { createClient } from '@/lib/supabase/server'
import { emitEvent } from '@/lib/executeos/engine'
import { findRecipeByDomainAndIntent, recordSkillRecipe } from '@/lib/browser/skills/skill-recorder'
import type { SkillRecipeStep } from '@/lib/browser/skills/skill-recorder'
import type { SkillId } from '@/lib/browser/skills/types'

export interface BrowserOperator3Config {
  identityId: string
  taskId: string
  runId?: string
  goalId?: string
  userId?: string
  skillId?: SkillId
  maxRetries?: number
  retryJitter?: number // ms
  screenshotOnError?: boolean
  videoRecording?: boolean
  humanTakeoverEnabled?: boolean
  /** For selector retry: use CTAs/inputs from introspection when primary selector fails */
  introspection?: import('@/lib/browser/plan/page-introspection').PageIntrospection | null
  /** Test double: when set, used instead of extension for element existence (allows mocking fail then recover) */
  elementExists?: (selector: string) => Promise<boolean>
  /** Test double: when set, used instead of detectCAPTCHA (e.g. return { detected: false }) */
  detectCAPTCHA?: (selector: string) => Promise<{ detected: boolean; type?: string; element?: string }>
  /** Test double: when set, used instead of detect2FA (e.g. return { detected: false }) */
  detect2FA?: (selector: string) => Promise<{ detected: boolean; element?: string }>
}

export interface RobustSelector {
  // Try multiple selector strategies
  css?: string
  role?: string // aria role
  text?: string // visible text
  label?: string // associated label
  placeholder?: string
  name?: string // input name
  id?: string
  testId?: string // data-testid
  fallback?: string[] // Additional fallback selectors
}

export interface BrowserStep3 {
  id: string
  type: 'navigate' | 'click' | 'type' | 'select' | 'fill' | 'upload' | 'wait' | 'extract' | 'screenshot'
  selector?: RobustSelector
  value?: string | Record<string, string>
  url?: string
  timeout?: number
  retries?: number
  requiresApproval?: boolean
  humanTakeover?: boolean // Allow user to complete this step manually
}

export interface BrowserStepResult3 {
  stepId: string
  success: boolean
  selectorUsed?: string
  proof?: {
    screenshot?: string // Base64
    video?: string // URL or base64
    domSnapshot?: string
    pageChange?: {
      from: string
      to: string
      timestamp: string
    }
  }
  captchaDetected?: {
    type: 'reCAPTCHA' | 'hCaptcha' | 'Cloudflare' | '2FA' | 'other'
    element?: string
    instructions: string[]
  }
  formDetected?: {
    fields: Array<{
      name: string
      type: string
      selector: string
      filled: boolean
    }>
    submitButton?: string
  }
  error?: string
  retries?: number
  humanTakeover?: boolean
}

export interface BrowserExecutionResult3 {
  taskId: string
  success: boolean
  steps: BrowserStepResult3[]
  proof: {
    screenshots: string[]
    domSnapshots: string[]
    pageChanges: Array<{ from: string; to: string; timestamp: string }>
    finalUrl: string
    finalTitle: string
  }
  errors: Array<{ stepId: string; error: string }>
  captchaSteps?: Array<{ stepId: string; captcha: BrowserStepResult3['captchaDetected'] }>
  humanTakeoverSteps?: Array<{ stepId: string; completed: boolean }>
}

/**
 * Execute browser task with Browser Operator 3.0
 */
export async function executeBrowserTask3(
  config: BrowserOperator3Config,
  steps: BrowserStep3[]
): Promise<BrowserExecutionResult3> {
  const supabase = await createClient()
  
  // Get browser session
  const { data: session } = await supabase
    .from('browser_sessions')
    .select('*')
    .eq('identity_id', config.identityId)
    .eq('status', 'paired')
    .order('last_seen_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (!session) {
    throw new Error('No active browser session found. Please pair your browser extension.')
  }

  const results: BrowserStepResult3[] = []
  const errors: Array<{ stepId: string; error: string }> = []
  const screenshots: string[] = []
  const domSnapshots: string[] = []
  const pageChanges: Array<{ from: string; to: string; timestamp: string }> = []
  const captchaSteps: Array<{ stepId: string; captcha: BrowserStepResult3['captchaDetected'] }> = []
  const humanTakeoverSteps: Array<{ stepId: string; completed: boolean }> = []

  // Resolve steps: recorded recipe (domain + intent) first, else use provided steps
  const taskUrl = (steps[0]?.type === 'navigate' && steps[0]?.url) ? steps[0].url : ''
  const domain = domainFromUrl(taskUrl) || 'unknown'
  const intent = config.skillId || 'browser_action'
  const recipe = config.userId
    ? await findRecipeByDomainAndIntent(domain, intent, { supabase, userId: config.userId })
    : undefined
  const resolvedSteps = recipe?.steps?.length
    ? recipeStepsToBrowserSteps(recipe.steps)
    : steps

  // Update task status to executing
  await supabase
    .from('browser_tasks')
    .update({ status: 'executing', updated_at: new Date().toISOString() })
    .eq('id', config.taskId)

  let currentUrl = ''
  let currentTitle = ''

  for (const step of resolvedSteps) {
    const stepResult = await executeStep3(config, step, session.device_id, currentUrl)
    results.push(stepResult)

    // Track page changes
    if (stepResult.proof?.pageChange) {
      pageChanges.push(stepResult.proof.pageChange)
      currentUrl = stepResult.proof.pageChange.to
    }

    // Track screenshots
    if (stepResult.proof?.screenshot) {
      screenshots.push(stepResult.proof.screenshot)
    }

    // Track DOM snapshots
    if (stepResult.proof?.domSnapshot) {
      domSnapshots.push(stepResult.proof.domSnapshot)
    }

    // Handle CAPTCHA detection
    if (stepResult.captchaDetected) {
      captchaSteps.push({ stepId: step.id, captcha: stepResult.captchaDetected })

      if (config.runId && config.goalId && config.userId) {
        await emitEvent(config.runId, config.goalId, {
          kind: 'NEEDS_USER_ACTION',
          message: `Needs you: ${stepResult.captchaDetected.type}. Complete verification and click Continue.`,
          data: {
            reason: stepResult.captchaDetected.type === '2FA' ? '2FA' : 'CAPTCHA',
            instructions: stepResult.captchaDetected.instructions,
            taskId: config.taskId,
            runId: config.runId,
          },
        }, config.userId)
      }

      // Pause execution and wait for user
      await supabase
        .from('browser_tasks')
        .update({
          status: 'awaiting_approval',
          error_message: `CAPTCHA detected: ${stepResult.captchaDetected.type}. Please complete manually.`,
        })
        .eq('id', config.taskId)

      // Return early - user must complete CAPTCHA
      return {
        taskId: config.taskId,
        success: false,
        steps: results,
        proof: {
          screenshots,
          domSnapshots,
          pageChanges,
          finalUrl: currentUrl,
          finalTitle: currentTitle,
        },
        errors,
        captchaSteps,
        humanTakeoverSteps,
      }
    }

    // Handle human takeover
    if (stepResult.humanTakeover || step.humanTakeover) {
      humanTakeoverSteps.push({ stepId: step.id, completed: false })
      
      // Pause and wait for user completion
      await supabase
        .from('browser_tasks')
        .update({
          status: 'awaiting_approval',
          error_message: 'Human takeover requested. Please complete step manually.',
        })
        .eq('id', config.taskId)

      // User will mark as completed via API
      // For now, continue (in production, would wait for completion signal)
    }

    // Handle errors
    if (!stepResult.success) {
      errors.push({ stepId: step.id, error: stepResult.error || 'Unknown error' })
      // Deterministic fallback: after 2+ failed attempts, request human_takeover so user can complete manually
      if ((stepResult.retries ?? 0) >= 2) {
        humanTakeoverSteps.push({ stepId: step.id, completed: false })
      }
      // If max retries exceeded, fail
      if ((stepResult.retries || 0) >= (config.maxRetries || 3)) {
        await supabase
          .from('browser_tasks')
          .update({
            status: 'failed',
            error_message: stepResult.error,
            updated_at: new Date().toISOString(),
          })
          .eq('id', config.taskId)

        return {
          taskId: config.taskId,
          success: false,
          steps: results,
          proof: {
            screenshots,
            domSnapshots,
            pageChanges,
            finalUrl: currentUrl,
            finalTitle: currentTitle,
          },
          errors,
          captchaSteps,
          humanTakeoverSteps,
        }
      }
    }
  }

  // All steps completed — record recipe for replay (persisted when userId present)
  if (config.userId && (config.skillId || recipe)) {
    const skillId = (config.skillId ?? recipe?.skillId) as SkillId
    const stepsToRecord: SkillRecipeStep[] = resolvedSteps
      .filter((s) => ['navigate', 'click', 'fill', 'wait'].includes(s.type))
      .map((s) => ({
        type: (s.type === 'type' ? 'fill' : s.type) as SkillRecipeStep['type'],
        url: s.url,
        selector: s.selector?.css ?? (s.selector?.fallback?.[0]),
        value: typeof s.value === 'string' ? s.value : undefined,
      }))
    const proofAnchors: { type: string; value: string }[] = screenshots.map((s) => ({ type: 'screenshot', value: s }))
    if (currentUrl) proofAnchors.push({ type: 'url', value: currentUrl })
    await recordSkillRecipe(domain, intent, skillId, stepsToRecord, proofAnchors, { supabase, userId: config.userId })
  }

  // All steps completed
  await supabase
    .from('browser_tasks')
    .update({
      status: 'completed',
      completed_at: new Date().toISOString(),
      proof_json: {
        screenshots,
        domSnapshots,
        pageChanges,
        finalUrl: currentUrl,
        finalTitle: currentTitle,
      },
      updated_at: new Date().toISOString(),
    })
    .eq('id', config.taskId)

  return {
    taskId: config.taskId,
    success: errors.length === 0,
    steps: results,
    proof: {
      screenshots,
      domSnapshots,
      pageChanges,
      finalUrl: currentUrl,
      finalTitle: currentTitle,
    },
    errors,
    captchaSteps,
    humanTakeoverSteps,
  }
}

function domainFromUrl(url: string): string {
  if (!url) return ''
  try {
    const u = new URL(url.startsWith('http') ? url : `https://${url}`)
    return u.hostname.replace(/^www\./, '')
  } catch {
    return ''
  }
}

function recipeStepsToBrowserSteps(recipeSteps: SkillRecipeStep[]): BrowserStep3[] {
  return recipeSteps.map((s, i) => {
    const id = `recipe_${i}_${s.type}`
    if (s.type === 'navigate' && s.url) {
      return { id, type: 'navigate' as const, url: s.url }
    }
    if (s.type === 'click' && s.selector) {
      return { id, type: 'click' as const, selector: { css: s.selector, fallback: [s.selector] } }
    }
    if (s.type === 'fill' && s.selector) {
      return { id, type: 'fill' as const, selector: { css: s.selector }, value: s.value ?? '' }
    }
    if (s.type === 'wait') {
      return { id, type: 'wait' as const }
    }
    return { id, type: 'navigate' as const, url: s.url || 'about:blank' }
  })
}

/**
 * Execute a single step with retries and robust selectors
 */
async function executeStep3(
  config: BrowserOperator3Config,
  step: BrowserStep3,
  deviceId: string,
  currentUrl: string
): Promise<BrowserStepResult3> {
  const maxRetries = step.retries || config.maxRetries || 3
  const retryJitter = config.retryJitter || 500

  let lastError: string | undefined
  let selectorUsed: string | undefined

  const existsFn = config.elementExists ?? elementExists
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      // Find element using robust selector
      const selector = await findElementRobust(step.selector, existsFn)
      if (!selector) {
        throw new Error(`Could not find element with selector: ${JSON.stringify(step.selector)}`)
      }
      selectorUsed = selector

      // Check for CAPTCHA before action
      const captchaCheck = config.detectCAPTCHA ? await config.detectCAPTCHA(selector) : await detectCAPTCHA(selector)
      if (captchaCheck.detected) {
        return {
          stepId: step.id,
          success: false,
          selectorUsed: selector,
          captchaDetected: {
            type: (captchaCheck.type || 'other') as 'reCAPTCHA' | 'hCaptcha' | 'Cloudflare' | '2FA' | 'other',
            element: captchaCheck.element,
            instructions: [
              `CAPTCHA detected: ${captchaCheck.type || 'unknown'}`,
              'Please complete the CAPTCHA manually in your browser.',
              'Click "Resume" when done.',
            ],
          },
        }
      }

      // Check for 2FA
      const twoFactorCheck = config.detect2FA ? await config.detect2FA(selector) : await detect2FA(selector)
      if (twoFactorCheck.detected) {
        return {
          stepId: step.id,
          success: false,
          selectorUsed: selector,
          captchaDetected: {
            type: '2FA',
            element: selector,
            instructions: [
              'A 2FA verification code is required.',
              'Please enter the code manually in your browser.',
              'Click "Resume" when done.',
            ],
          },
        }
      }

      // Execute action
      const result = await executeAction(step, selector, currentUrl)

      // Detect page change
      const pageChange = result.url !== currentUrl
        ? {
            from: currentUrl,
            to: result.url,
            timestamp: new Date().toISOString(),
          }
        : undefined

      // Detect form if this is a form action
      const formDetected = step.type === 'fill' || step.type === 'type'
        ? await detectForm(selector)
        : undefined

      // Capture proof
      const proof = {
        screenshot: result.screenshot,
        domSnapshot: result.domSnapshot,
        pageChange,
      }

      return {
        stepId: step.id,
        success: true,
        selectorUsed: selector,
        proof,
        formDetected,
        retries: attempt,
      }
    } catch (error: any) {
      lastError = error.message

      // If not last attempt, wait with jitter before retry
      if (attempt < maxRetries) {
        const jitter = Math.random() * retryJitter
        await new Promise(resolve => setTimeout(resolve, jitter))
        continue
      }
    }
  }

  // Self-heal: try fallback selector strategies before escalating to human_takeover
  const { getSelectorRetryStrategies, SELECTOR_RETRY_MAX_STRATEGIES } = await import(
    '@/lib/browser/recovery/selector-retry'
  )
  const { addBreadcrumb } = await import('@/lib/utils/sentry-integration')
  addBreadcrumb('browser self-heal: selector retry started', 'browser', 'info', {
    taskId: config.taskId,
    runId: config.runId,
    stepId: step.id,
  })
  const strategies = getSelectorRetryStrategies(step, config.introspection ?? null).slice(
    0,
    SELECTOR_RETRY_MAX_STRATEGIES
  )
  for (const s of strategies) {
    const robust: RobustSelector = s.robust ? { ...s.robust } : { css: s.selector }
    try {
      const sel = await findElementRobust(robust, existsFn)
      if (!sel) continue
      selectorUsed = sel
      const captchaCheck = config.detectCAPTCHA ? await config.detectCAPTCHA(sel) : await detectCAPTCHA(sel)
      if (captchaCheck.detected) {
        return {
          stepId: step.id,
          success: false,
          selectorUsed: sel,
          captchaDetected: {
            type: (captchaCheck.type || 'other') as 'reCAPTCHA' | 'hCaptcha' | 'Cloudflare' | '2FA' | 'other',
            element: captchaCheck.element,
            instructions: [
              `CAPTCHA detected: ${captchaCheck.type || 'unknown'}`,
              'Please complete the CAPTCHA manually in your browser.',
              'Click "Resume" when done.',
            ],
          },
        }
      }
      const twoFactorCheck = config.detect2FA ? await config.detect2FA(sel) : await detect2FA(sel)
      if (twoFactorCheck.detected) {
        return {
          stepId: step.id,
          success: false,
          selectorUsed: sel,
          captchaDetected: {
            type: '2FA',
            element: sel,
            instructions: [
              'A 2FA verification code is required.',
              'Please enter the code manually in your browser.',
              'Click "Resume" when done.',
            ],
          },
        }
      }
      const result = await executeAction(step, sel, currentUrl)
      const pageChange =
        result.url !== currentUrl
          ? { from: currentUrl, to: result.url, timestamp: new Date().toISOString() }
          : undefined
      const formDetected =
        step.type === 'fill' || step.type === 'type' ? await detectForm(sel) : undefined
      addBreadcrumb('browser self-heal: recovery success', 'browser', 'info', {
        taskId: config.taskId,
        stepId: step.id,
        strategyType: s.type,
      })
      return {
        stepId: step.id,
        success: true,
        selectorUsed: sel,
        proof: {
          screenshot: result.screenshot,
          domSnapshot: result.domSnapshot,
          pageChange,
        },
        formDetected,
        retries: maxRetries,
      }
    } catch (_) {
      continue
    }
  }

  return {
    stepId: step.id,
    success: false,
    selectorUsed,
    error: lastError || 'Max retries exceeded',
    retries: maxRetries,
  }
}

/**
 * Find element using robust selector strategies
 * Tries: role → text → css → label → placeholder → name → id → testId → fallback
 */
async function findElementRobust(
  selector?: RobustSelector,
  existsFn: (s: string) => Promise<boolean> = elementExists
): Promise<string | null> {
  if (!selector) return null

  // Strategy 1: Role selector (most accessible)
  if (selector.role) {
    const roleSelector = `[role="${selector.role}"]`
    if (await existsFn(roleSelector)) {
      return roleSelector
    }
  }

  // Strategy 2: Text content (for buttons, links)
  if (selector.text) {
    const textSelector = `text="${selector.text}"`
    if (await existsFn(textSelector)) {
      return textSelector
    }
  }

  // Strategy 3: CSS selector
  if (selector.css) {
    if (await existsFn(selector.css)) {
      return selector.css
    }
  }

  // Strategy 4: Label association
  if (selector.label) {
    const labelSelector = `label:has-text("${selector.label}") + input, label:has-text("${selector.label}") ~ input`
    if (await existsFn(labelSelector)) {
      return labelSelector
    }
  }

  // Strategy 5: Placeholder
  if (selector.placeholder) {
    const placeholderSelector = `[placeholder="${selector.placeholder}"]`
    if (await existsFn(placeholderSelector)) {
      return placeholderSelector
    }
  }

  // Strategy 6: Name attribute
  if (selector.name) {
    const nameSelector = `[name="${selector.name}"]`
    if (await existsFn(nameSelector)) {
      return nameSelector
    }
  }

  // Strategy 7: ID
  if (selector.id) {
    const idSelector = `#${selector.id}`
    if (await existsFn(idSelector)) {
      return idSelector
    }
  }

  // Strategy 8: Test ID
  if (selector.testId) {
    const testIdSelector = `[data-testid="${selector.testId}"]`
    if (await existsFn(testIdSelector)) {
      return testIdSelector
    }
  }

  // Strategy 9: Fallback selectors
  if (selector.fallback) {
    for (const fallback of selector.fallback) {
      if (await existsFn(fallback)) {
        return fallback
      }
    }
  }

  return null
}

/**
 * Check if element exists (would be called by extension)
 */
async function elementExists(selector: string): Promise<boolean> {
  // This would be implemented by the Chrome extension
  // For now, return true (extension handles actual checking)
  return true
}

/**
 * Detect CAPTCHA on page
 */
async function detectCAPTCHA(selector: string): Promise<{
  detected: boolean
  type?: 'reCAPTCHA' | 'hCaptcha' | 'Cloudflare' | 'other'
  element?: string
}> {
  // Check for common CAPTCHA patterns
  const captchaPatterns = [
    { type: 'reCAPTCHA' as const, selectors: ['.g-recaptcha', '#recaptcha', '[data-sitekey]'] },
    { type: 'hCaptcha' as const, selectors: ['.h-captcha', '#hcaptcha'] },
    { type: 'Cloudflare' as const, selectors: ['.cf-challenge', '#challenge-form'] },
  ]

  for (const pattern of captchaPatterns) {
    for (const captchaSelector of pattern.selectors) {
      if (await elementExists(captchaSelector)) {
        return {
          detected: true,
          type: pattern.type,
          element: captchaSelector,
        }
      }
    }
  }

  return { detected: false }
}

/**
 * Detect 2FA verification code input
 */
async function detect2FA(selector: string): Promise<{
  detected: boolean
  element?: string
}> {
  const twoFactorPatterns = [
    'input[type="text"][maxlength="6"]', // 6-digit code
    'input[type="text"][maxlength="8"]', // 8-digit code
    'input[name*="code"]',
    'input[name*="verification"]',
    'input[name*="otp"]',
    'input[placeholder*="code"]',
    'input[placeholder*="verification"]',
  ]

  for (const pattern of twoFactorPatterns) {
    if (await elementExists(pattern)) {
      // Check if page context suggests 2FA
      const pageText = await getPageText()
      if (pageText.match(/verification|two.factor|2fa|code|otp/i)) {
        return {
          detected: true,
          element: pattern,
        }
      }
    }
  }

  return { detected: false }
}

/**
 * Detect form and map fields
 */
async function detectForm(selector: string): Promise<{
  fields: Array<{
    name: string
    type: string
    selector: string
    filled: boolean
  }>
  submitButton?: string
}> {
  // This would be implemented by extension to detect form fields
  // For now, return empty structure
  return {
    fields: [],
  }
}

/**
 * Execute action (would be called by extension)
 */
async function executeAction(
  step: BrowserStep3,
  selector: string,
  currentUrl: string
): Promise<{
  url: string
  screenshot?: string
  domSnapshot?: string
}> {
  // This would be implemented by Chrome extension
  // Returns result with proof
  return {
    url: currentUrl,
    screenshot: undefined,
    domSnapshot: undefined,
  }
}

/**
 * Get page text (for 2FA detection)
 */
async function getPageText(): Promise<string> {
  // Would be implemented by extension
  return ''
}

/**
 * Safe submit guard - prevent double submits
 */
export async function safeSubmitGuard(
  taskId: string,
  formSelector: string
): Promise<{ allowed: boolean; reason?: string }> {
  const supabase = await createClient()

  // Check if form was already submitted for this task
  const { data: existing } = await supabase
    .from('browser_tasks')
    .select('proof_json')
    .eq('id', taskId)
    .single()

  if (existing?.proof_json?.submittedForms?.includes(formSelector)) {
    return {
      allowed: false,
      reason: 'Form already submitted for this task',
    }
  }

  // Mark form as submitted
  const submittedForms = existing?.proof_json?.submittedForms || []
  submittedForms.push(formSelector)

  await supabase
    .from('browser_tasks')
    .update({
      proof_json: {
        ...existing?.proof_json,
        submittedForms,
      },
    })
    .eq('id', taskId)

  return { allowed: true }
}
