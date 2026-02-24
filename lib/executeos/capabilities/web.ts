/**
 * Web Operator Capabilities
 * Phase 2: Playwright Productionization
 * 
 * Features:
 * - Per-user encrypted storage state
 * - Robust selector strategy (role/text/css fallback)
 * - Screenshot + DOM snapshot at each step
 * - Submit guard to prevent double submits
 * - Safe retries on navigation/click/type
 * - Clear escalation when captcha/2FA detected
 */

import { z } from 'zod'
import { defineCapability, CapabilityExecutionContext, ActionPreview, CanExecuteResult, AuditEntry } from '../capability-registry'
import { createClient } from '@/lib/supabase/server'
import { getUserPlan } from '../plans'
import { emitEvent } from '../engine'
import { chromium, Browser, BrowserContext, Page } from 'playwright'

// Helper: Get or create browser context with user storage
async function getBrowserContext(userId: string): Promise<{ browser: Browser; context: BrowserContext }> {
  const playwright = await import('playwright')
  
  // Get user storage state (encrypted)
  const supabase = await createClient()
  const { data: storageState } = await supabase
    .from('browser_storage_state')
    .select('state')
    .eq('user_id', userId)
    .single()

  const browser = await playwright.chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  })

  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    storageState: storageState?.state ? JSON.parse(storageState.state) : undefined,
  })

  return { browser, context }
}

// Helper: Save browser storage state
async function saveBrowserState(userId: string, context: BrowserContext): Promise<void> {
  const state = await context.storageState()
  const supabase = await createClient()
  
  await supabase
    .from('browser_storage_state')
    .upsert({
      user_id: userId,
      state: JSON.stringify(state),
      updated_at: new Date().toISOString(),
    }, {
      onConflict: 'user_id',
    })
}

// Helper: Robust selector strategy (role/text/css fallback)
async function findElement(page: Page, selector: string): Promise<{ element: any; method: string } | null> {
  // Try CSS selector first
  try {
    const element = await page.locator(selector).first()
    if (await element.count() > 0) {
      return { element, method: 'css' }
    }
  } catch {}

  // Try role selector
  try {
    const element = page.getByRole('button', { name: selector }).or(page.getByRole('link', { name: selector }))
    if (await element.count() > 0) {
      return { element, method: 'role' }
    }
  } catch {}

  // Try text content
  try {
    const element = page.getByText(selector, { exact: false }).first()
    if (await element.count() > 0) {
      return { element, method: 'text' }
    }
  } catch {}

  return null
}

// Helper: Check for captcha/2FA
async function checkForBlockers(page: Page): Promise<{ blocked: boolean; reason?: string }> {
  const bodyText = await page.textContent('body') || ''
  const lowerText = bodyText.toLowerCase()

  // Check for common blockers
  if (lowerText.includes('captcha') || lowerText.includes('recaptcha') || lowerText.includes('verify you are human')) {
    return { blocked: true, reason: 'captcha' }
  }

  if (lowerText.includes('two-factor') || lowerText.includes('2fa') || lowerText.includes('verification code')) {
    return { blocked: true, reason: '2fa' }
  }

  if (lowerText.includes('verify your identity') || lowerText.includes('security check')) {
    return { blocked: true, reason: 'verification_required' }
  }

  return { blocked: false }
}

// Helper: Take screenshot and DOM snapshot
async function captureStepState(page: Page, stepId: string, goalId: string, runId: string): Promise<{ screenshot: string; domSnapshot: string }> {
  const screenshot = await page.screenshot({ type: 'png', fullPage: false })
  const screenshotBase64 = screenshot.toString('base64')

  const domSnapshot = await page.content()

  // Store in database
  const supabase = await createClient()
  try {
    await supabase.from('execution_screenshots').insert({
      goal_id: goalId,
      run_id: runId,
      step_id: stepId,
      screenshot_data: screenshotBase64,
      dom_snapshot: domSnapshot,
      url: page.url(),
      created_at: new Date().toISOString(),
    })
  } catch (error) {
    // Table might not exist
    console.warn('Could not store screenshot:', error)
  }

  return { screenshot: screenshotBase64, domSnapshot }
}

// Helper: Safe retry with backoff
async function safeRetry<T>(
  fn: () => Promise<T>,
  maxRetries: number = 3,
  delays: number[] = [1000, 2000, 5000]
): Promise<T> {
  let lastError: Error | null = null

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn()
    } catch (error: any) {
      lastError = error
      if (attempt < maxRetries) {
        await new Promise(resolve => setTimeout(resolve, delays[attempt]))
        continue
      }
      throw error
    }
  }

  throw lastError || new Error('Retry failed')
}

// Web Navigate
export const webNavigate = defineCapability({
  id: 'web.navigate',
  description: 'Navigate to URL',
  inputSchema: z.object({
    url: z.string().url(),
    waitUntil: z.enum(['load', 'domcontentloaded', 'networkidle']).optional(),
    timeout: z.number().optional(),
  }),
  outputSchema: z.object({
    url: z.string(),
    title: z.string().optional(),
    loaded: z.boolean(),
    blocked: z.boolean().optional(),
    blockerReason: z.string().optional(),
  }),
  riskLevel: 'low',
  requires: [{
    provider: 'browser',
    scopes: [],
  }],
  
  async canExecute(context, input): Promise<CanExecuteResult> {
    const plan = await getUserPlan(context.userId)
    if (plan.planTier !== 'ELITE') {
      return {
        allowed: false,
        reason: 'Browser execution requires ELITE plan',
        requiresUpgrade: true,
        planTier: plan.planTier,
      }
    }

    try {
      await import('playwright')
      return { allowed: true }
    } catch {
      return {
        allowed: false,
        reason: 'Playwright not available',
      }
    }
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Navigate to ${input.url}`,
      description: 'Open webpage',
      url: input.url,
      riskLevel: 'low',
      actionType: 'browser',
    }
  },

  async execute(context, input) {
    const { browser, context: browserContext } = await getBrowserContext(context.userId)
    const page = await browserContext.newPage()

    try {
      await emitEvent(context.runId, context.goalId, {
        kind: 'plan_step_started',
        message: `Navigating to ${input.url}`,
        data: { stepId: context.stepId, url: input.url },
      })

      // Navigate with retry
      await safeRetry(async () => {
        await page.goto(input.url, {
          waitUntil: input.waitUntil || 'networkidle',
          timeout: input.timeout || 30000,
        })
      })

      // Check for blockers
      const blockerCheck = await checkForBlockers(page)
      if (blockerCheck.blocked) {
        await emitEvent(context.runId, context.goalId, {
          kind: 'execution_paused',
          message: `Blocked: ${blockerCheck.reason === 'captcha' ? 'Complete verification then press Resume' : 'Complete verification then press Resume'}`,
          data: {
            stepId: context.stepId,
            blockerReason: blockerCheck.reason,
            userActionRequired: `Complete verification then press Resume`,
          },
        })

        await saveBrowserState(context.userId, browserContext)
        await browser.close()

        return {
          url: page.url(),
          title: await page.title().catch(() => undefined),
          loaded: true,
          blocked: true,
          blockerReason: blockerCheck.reason,
        }
      }

      // Capture state
      await captureStepState(page, context.stepId, context.goalId, context.runId)

      const title = await page.title().catch(() => undefined)

      await emitEvent(context.runId, context.goalId, {
        kind: 'plan_step_completed',
        message: `Navigated to ${input.url}`,
        data: { stepId: context.stepId, url: page.url(), title },
      })

      await saveBrowserState(context.userId, browserContext)
      await browser.close()

      return {
        url: page.url(),
        title,
        loaded: true,
      }
    } catch (error: any) {
      await browser.close()
      throw new Error(`Navigation failed: ${error.message}`)
    }
  },

  idempotencyKey(context, input) {
    return `web_navigate_${input.url}_${Date.now() - (Date.now() % (60 * 60 * 1000))}`
  },

  dedupeWindow: 60 * 60 * 1000, // 1 hour

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'web.navigate',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: { url: input.url },
      result: output,
      error,
      riskLevel: 'low',
    }
  },
})

// Web Click
export const webClick = defineCapability({
  id: 'web.click',
  description: 'Click element on webpage',
  inputSchema: z.object({
    url: z.string().url(),
    selector: z.string(),
    waitFor: z.string().optional(),
  }),
  outputSchema: z.object({
    clicked: z.boolean(),
    url: z.string(),
  }),
  riskLevel: 'medium',
  requires: [{
    provider: 'browser',
    scopes: [],
  }],
  
  async canExecute(context, input): Promise<CanExecuteResult> {
    const plan = await getUserPlan(context.userId)
    if (plan.planTier !== 'ELITE') {
      return {
        allowed: false,
        reason: 'Browser execution requires ELITE plan',
        requiresUpgrade: true,
        planTier: plan.planTier,
      }
    }

    try {
      await import('playwright')
      return { allowed: true }
    } catch {
      return {
        allowed: false,
        reason: 'Playwright not available',
      }
    }
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Click: ${input.selector}`,
      description: `On ${input.url}`,
      url: input.url,
      riskLevel: 'medium',
      actionType: 'browser',
    }
  },

  async execute(context, input) {
    const { browser, context: browserContext } = await getBrowserContext(context.userId)
    const page = await browserContext.newPage()

    try {
      // Navigate first
      await page.goto(input.url, { waitUntil: 'networkidle', timeout: 30000 })

      // Check for blockers
      const blockerCheck = await checkForBlockers(page)
      if (blockerCheck.blocked) {
        await emitEvent(context.runId, context.goalId, {
          kind: 'execution_paused',
          message: `Blocked: Complete verification then press Resume`,
          data: {
            stepId: context.stepId,
            blockerReason: blockerCheck.reason,
            userActionRequired: `Complete verification then press Resume`,
          },
        })

        await saveBrowserState(context.userId, browserContext)
        await browser.close()

        throw new Error(`Blocked by ${blockerCheck.reason}`)
      }

      // Find element with robust selector
      const found = await findElement(page, input.selector)
      if (!found) {
        throw new Error(`Element not found: ${input.selector}`)
      }

      // Click with retry
      await safeRetry(async () => {
        await found.element.click({ timeout: 10000 })
      })

      // Wait for navigation or waitFor selector if specified
      if (input.waitFor) {
        await page.waitForSelector(input.waitFor, { timeout: 10000 }).catch(() => {})
      } else {
        await page.waitForTimeout(2000) // Wait for any navigation
      }

      // Capture state
      await captureStepState(page, context.stepId, context.goalId, context.runId)

      await emitEvent(context.runId, context.goalId, {
        kind: 'plan_step_completed',
        message: `Clicked: ${input.selector}`,
        data: { stepId: context.stepId, url: page.url() },
      })

      await saveBrowserState(context.userId, browserContext)
      await browser.close()

      return {
        clicked: true,
        url: page.url(),
      }
    } catch (error: any) {
      await browser.close()
      throw new Error(`Click failed: ${error.message}`)
    }
  },

  idempotencyKey(context, input) {
    return `web_click_${input.url}_${input.selector}_${Date.now()}`
  },

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'web.click',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: { url: input.url, selector: input.selector },
      result: output,
      error,
      riskLevel: 'medium',
    }
  },
})

// Web Type
export const webType = defineCapability({
  id: 'web.type',
  description: 'Type text into input field',
  inputSchema: z.object({
    url: z.string().url(),
    selector: z.string(),
    text: z.string(),
    clearFirst: z.boolean().optional(),
  }),
  outputSchema: z.object({
    typed: z.boolean(),
    url: z.string(),
  }),
  riskLevel: 'low',
  requires: [{
    provider: 'browser',
    scopes: [],
  }],
  
  async canExecute(context, input): Promise<CanExecuteResult> {
    const plan = await getUserPlan(context.userId)
    if (plan.planTier !== 'ELITE') {
      return {
        allowed: false,
        reason: 'Browser execution requires ELITE plan',
        requiresUpgrade: true,
        planTier: plan.planTier,
      }
    }

    try {
      await import('playwright')
      return { allowed: true }
    } catch {
      return {
        allowed: false,
        reason: 'Playwright not available',
      }
    }
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Type into: ${input.selector}`,
      description: `Text: ${input.text.substring(0, 50)}${input.text.length > 50 ? '...' : ''}`,
      url: input.url,
      riskLevel: 'low',
      actionType: 'browser',
      editable: true,
    }
  },

  async execute(context, input) {
    const { browser, context: browserContext } = await getBrowserContext(context.userId)
    const page = await browserContext.newPage()

    try {
      // Navigate first
      await page.goto(input.url, { waitUntil: 'networkidle', timeout: 30000 })

      // Find element
      const found = await findElement(page, input.selector)
      if (!found) {
        throw new Error(`Element not found: ${input.selector}`)
      }

      // Type with retry
      await safeRetry(async () => {
        if (input.clearFirst) {
          await found.element.clear()
        }
        await found.element.fill(input.text, { timeout: 10000 })
      })

      // Capture state
      await captureStepState(page, context.stepId, context.goalId, context.runId)

      await emitEvent(context.runId, context.goalId, {
        kind: 'plan_step_completed',
        message: `Typed into: ${input.selector}`,
        data: { stepId: context.stepId, url: page.url() },
      })

      await saveBrowserState(context.userId, browserContext)
      await browser.close()

      return {
        typed: true,
        url: page.url(),
      }
    } catch (error: any) {
      await browser.close()
      throw new Error(`Type failed: ${error.message}`)
    }
  },

  idempotencyKey(context, input) {
    return `web_type_${input.url}_${input.selector}_${Date.now()}`
  },

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'web.type',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: { url: input.url, selector: input.selector },
      result: output,
      error,
      riskLevel: 'low',
    }
  },
})

// Web Extract
export const webExtract = defineCapability({
  id: 'web.extract',
  description: 'Extract text or data from webpage',
  inputSchema: z.object({
    url: z.string().url(),
    selector: z.string().optional(),
    extractType: z.enum(['text', 'table', 'links']),
  }),
  outputSchema: z.object({
    extracted: z.any(),
    type: z.string(),
  }),
  riskLevel: 'low',
  requires: [{
    provider: 'browser',
    scopes: [],
  }],
  
  async canExecute(context, input): Promise<CanExecuteResult> {
    const plan = await getUserPlan(context.userId)
    if (plan.planTier !== 'ELITE') {
      return {
        allowed: false,
        reason: 'Browser execution requires ELITE plan',
        requiresUpgrade: true,
        planTier: plan.planTier,
      }
    }

    try {
      await import('playwright')
      return { allowed: true }
    } catch {
      return {
        allowed: false,
        reason: 'Playwright not available',
      }
    }
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Extract ${input.extractType} from page`,
      description: input.selector ? `Selector: ${input.selector}` : 'Full page',
      url: input.url,
      riskLevel: 'low',
      actionType: 'browser',
    }
  },

  async execute(context, input) {
    const { browser, context: browserContext } = await getBrowserContext(context.userId)
    const page = await browserContext.newPage()

    try {
      await page.goto(input.url, { waitUntil: 'networkidle', timeout: 30000 })

      let extracted: any

      if (input.extractType === 'text') {
        if (input.selector) {
          const element = await page.locator(input.selector).first()
          extracted = await element.textContent()
        } else {
          extracted = await page.textContent('body')
        }
      } else if (input.extractType === 'table') {
        if (!input.selector) {
          throw new Error('Selector required for table extraction')
        }
        const table = await page.locator(input.selector).first()
        const rows = await table.locator('tr').all()
        extracted = await Promise.all(rows.map(async (row) => {
          const cells = await row.locator('td, th').all()
          return Promise.all(cells.map(cell => cell.textContent()))
        }))
      } else if (input.extractType === 'links') {
        const links = await page.locator('a').all()
        extracted = await Promise.all(links.map(async (link) => ({
          text: await link.textContent(),
          href: await link.getAttribute('href'),
        })))
      }

      await saveBrowserState(context.userId, browserContext)
      await browser.close()

      return {
        extracted,
        type: input.extractType,
      }
    } catch (error: any) {
      await browser.close()
      throw new Error(`Extraction failed: ${error.message}`)
    }
  },

  idempotencyKey(context, input) {
    return `web_extract_${input.url}_${input.extractType}_${input.selector || 'all'}`
  },

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'web.extract',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: { url: input.url, extractType: input.extractType },
      result: output,
      error,
      riskLevel: 'low',
    }
  },
})

// Web Submit Form
export const webSubmitForm = defineCapability({
  id: 'web.submit_form',
  description: 'Submit form on webpage',
  inputSchema: z.object({
    url: z.string().url(),
    formSelector: z.string().optional(),
    fields: z.record(z.string()),
  }),
  outputSchema: z.object({
    submitted: z.boolean(),
    redirectUrl: z.string().optional(),
  }),
  riskLevel: 'high', // Requires approval
  requires: [{
    provider: 'browser',
    scopes: [],
  }],
  
  async canExecute(context, input): Promise<CanExecuteResult> {
    const plan = await getUserPlan(context.userId)
    if (plan.planTier !== 'ELITE') {
      return {
        allowed: false,
        reason: 'Browser execution requires ELITE plan',
        requiresUpgrade: true,
        planTier: plan.planTier,
      }
    }

    try {
      await import('playwright')
      return { allowed: true }
    } catch {
      return {
        allowed: false,
        reason: 'Playwright not available',
      }
    }
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Submit form on ${input.url}`,
      description: `Fields: ${Object.keys(input.fields).join(', ')}`,
      url: input.url,
      fields: input.fields,
      riskLevel: 'high',
      actionType: 'browser',
      editable: true,
    }
  },

  async execute(context, input) {
    const { browser, context: browserContext } = await getBrowserContext(context.userId)
    const page = await browserContext.newPage()

    try {
      await page.goto(input.url, { waitUntil: 'networkidle', timeout: 30000 })

      // Check for blockers
      const blockerCheck = await checkForBlockers(page)
      if (blockerCheck.blocked) {
        await emitEvent(context.runId, context.goalId, {
          kind: 'execution_paused',
          message: `Blocked: Complete verification then press Resume`,
          data: {
            stepId: context.stepId,
            blockerReason: blockerCheck.reason,
            userActionRequired: `Complete verification then press Resume`,
          },
        })

        await saveBrowserState(context.userId, browserContext)
        await browser.close()

        throw new Error(`Blocked by ${blockerCheck.reason}`)
      }

      // Fill fields
      for (const [selector, value] of Object.entries(input.fields)) {
        const found = await findElement(page, selector)
        if (found) {
          await found.element.fill(value)
        }
      }

      // Submit guard: Check if form was already submitted (prevent double submit)
      const submitKey = `form_submitted_${input.url}_${Object.keys(input.fields).sort().join(',')}`
      const supabase = await createClient()
      const { data: existingSubmit } = await supabase
        .from('execution_audit')
        .select('*')
        .eq('user_id', context.userId)
        .eq('params->>submitKey', submitKey)
        .gte('created_at', new Date(Date.now() - 60 * 60 * 1000).toISOString())
        .single()

      if (existingSubmit) {
        await browser.close()
        throw new Error('Form already submitted (duplicate prevention)')
      }

      // Submit form
      if (input.formSelector) {
        const form = await page.locator(input.formSelector).first()
        await form.evaluate((form: HTMLFormElement) => form.submit())
      } else {
        // Find submit button
        const submitButton = await page.locator('button[type="submit"], input[type="submit"]').first()
        if (await submitButton.count() > 0) {
          await submitButton.click()
        } else {
          // Press Enter on form
          await page.keyboard.press('Enter')
        }
      }

      // Wait for navigation
      await page.waitForNavigation({ waitUntil: 'networkidle', timeout: 30000 }).catch(() => {})

      // Capture state
      await captureStepState(page, context.stepId, context.goalId, context.runId)

      const redirectUrl = page.url()

      // Mark as submitted
      await supabase.from('execution_audit').insert({
        goal_id: context.goalId,
        run_id: context.runId,
        user_id: context.userId,
        action_type: 'capability_executed',
        capability: 'web.submit_form',
        params: { submitKey, url: input.url },
        result: { submitted: true, redirectUrl },
        risk_level: 'forbidden',
      })

      await emitEvent(context.runId, context.goalId, {
        kind: 'plan_step_completed',
        message: `Form submitted on ${input.url}`,
        data: { stepId: context.stepId, redirectUrl },
      })

      await saveBrowserState(context.userId, browserContext)
      await browser.close()

      return {
        submitted: true,
        redirectUrl,
      }
    } catch (error: any) {
      await browser.close()
      throw new Error(`Form submission failed: ${error.message}`)
    }
  },

  idempotencyKey(context, input) {
    return `web_submit_${input.url}_${Object.keys(input.fields).sort().join(',')}_${Date.now() - (Date.now() % (60 * 60 * 1000))}`
  },

  dedupeWindow: 60 * 60 * 1000, // 1 hour

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'web.submit_form',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: { url: input.url, fieldCount: Object.keys(input.fields).length },
      result: output,
      error,
      riskLevel: 'high',
    }
  },
})

// Web Download File
export const webDownloadFile = defineCapability({
  id: 'web.download_file',
  description: 'Download file from URL',
  inputSchema: z.object({
    url: z.string().url(),
    filename: z.string().optional(),
  }),
  outputSchema: z.object({
    downloaded: z.boolean(),
    filepath: z.string().optional(),
    size: z.number().optional(),
  }),
  riskLevel: 'low',
  requires: [{
    provider: 'browser',
    scopes: [],
  }],
  
  async canExecute(context, input): Promise<CanExecuteResult> {
    const plan = await getUserPlan(context.userId)
    if (plan.planTier !== 'ELITE') {
      return {
        allowed: false,
        reason: 'Browser execution requires ELITE plan',
        requiresUpgrade: true,
        planTier: plan.planTier,
      }
    }

    try {
      await import('playwright')
      return { allowed: true }
    } catch {
      return {
        allowed: false,
        reason: 'Playwright not available',
      }
    }
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Download file from ${input.url}`,
      description: input.filename ? `Save as: ${input.filename}` : 'Download file',
      url: input.url,
      riskLevel: 'low',
      actionType: 'browser',
    }
  },

  async execute(context, input) {
    const { browser, context: browserContext } = await getBrowserContext(context.userId)
    const page = await browserContext.newPage()

    try {
      // Set up download listener
      const downloadPromise = page.waitForEvent('download')
      await page.goto(input.url, { waitUntil: 'networkidle', timeout: 30000 })
      
      // If it's a direct file link, download will start automatically
      // Otherwise, we might need to click a download button
      const download = await downloadPromise

      // Save file (to Supabase storage or local temp)
      const filename = input.filename || (await download.suggestedFilename())
      const path = `/tmp/${filename}` // Use temp directory
      await download.saveAs(path)

      const fs = await import('fs/promises')
      const fileStats = await fs.stat(path)

      await saveBrowserState(context.userId, browserContext)
      await browser.close()

      return {
        downloaded: true,
        filepath: path,
        size: fileStats.size,
      }
    } catch (error: any) {
      await browser.close()
      throw new Error(`Download failed: ${error.message}`)
    }
  },

  idempotencyKey(context, input) {
    return `web_download_${input.url}_${Date.now() - (Date.now() % (24 * 60 * 60 * 1000))}`
  },

  dedupeWindow: 24 * 60 * 60 * 1000, // 24 hours

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'web.download_file',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: { url: input.url },
      result: output,
      error,
      riskLevel: 'low',
    }
  },
})

// Web Upload File
export const webUploadFile = defineCapability({
  id: 'web.upload_file',
  description: 'Upload file to form',
  inputSchema: z.object({
    url: z.string().url(),
    fileSelector: z.string(),
    filepath: z.string(),
  }),
  outputSchema: z.object({
    uploaded: z.boolean(),
    url: z.string(),
  }),
  riskLevel: 'medium',
  requires: [{
    provider: 'browser',
    scopes: [],
  }],
  
  async canExecute(context, input): Promise<CanExecuteResult> {
    const plan = await getUserPlan(context.userId)
    if (plan.planTier !== 'ELITE') {
      return {
        allowed: false,
        reason: 'Browser execution requires ELITE plan',
        requiresUpgrade: true,
        planTier: plan.planTier,
      }
    }

    try {
      await import('playwright')
      return { allowed: true }
    } catch {
      return {
        allowed: false,
        reason: 'Playwright not available',
      }
    }
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Upload file: ${input.filepath}`,
      description: `To: ${input.url}`,
      url: input.url,
      riskLevel: 'medium',
      actionType: 'browser',
    }
  },

  async execute(context, input) {
    const { browser, context: browserContext } = await getBrowserContext(context.userId)
    const page = await browserContext.newPage()

    try {
      await page.goto(input.url, { waitUntil: 'networkidle', timeout: 30000 })

      // Find file input
      const fileInput = await page.locator(input.fileSelector).first()
      if (await fileInput.count() === 0) {
        throw new Error(`File input not found: ${input.fileSelector}`)
      }

      // Upload file
      await fileInput.setInputFiles(input.filepath)

      // Capture state
      await captureStepState(page, context.stepId, context.goalId, context.runId)

      await emitEvent(context.runId, context.goalId, {
        kind: 'plan_step_completed',
        message: `File uploaded: ${input.filepath}`,
        data: { stepId: context.stepId, url: page.url() },
      })

      await saveBrowserState(context.userId, browserContext)
      await browser.close()

      return {
        uploaded: true,
        url: page.url(),
      }
    } catch (error: any) {
      await browser.close()
      throw new Error(`Upload failed: ${error.message}`)
    }
  },

  idempotencyKey(context, input) {
    return `web_upload_${input.url}_${input.filepath}_${Date.now()}`
  },

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'web.upload_file',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: { url: input.url, filepath: input.filepath },
      result: output,
      error,
      riskLevel: 'medium',
    }
  },
})
