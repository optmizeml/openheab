/**
 * Browser Operator - Playwright Implementation
 * Phase 2: Complete browser automation with screenshots and event logging
 */

import { createServiceClient } from '@/lib/supabase/service'
import { emitEvent } from './engine'

// Helper function to determine action type from click selector
function determineActionTypeFromClick(selector: string, url: string): string | null {
  const selectorLower = selector.toLowerCase()
  const urlLower = url.toLowerCase()

  // Subscription cancellation buttons
  if (selectorLower.includes('cancel') || selectorLower.includes('unsubscribe')) {
    return 'cancel_subscription'
  }

  // Delete account buttons
  if (selectorLower.includes('delete') && selectorLower.includes('account')) {
    return 'delete_account'
  }

  // Payment/charge buttons
  if (selectorLower.includes('pay') || selectorLower.includes('charge') || selectorLower.includes('purchase')) {
    return 'charge_payment'
  }

  // Download buttons (not a real-world change, but track it)
  if (selectorLower.includes('download')) {
    return null // Downloads don't create action records
  }

  // Default: don't create action record for generic clicks
  return null
}

export interface BrowserOperatorContext {
  goalId: string
  runId: string
  userId: string
  stepId: string
  url?: string // Optional URL for context
}

export interface BrowserAction {
  type: 'navigate' | 'fill' | 'click' | 'submit' | 'wait' | 'screenshot'
  url?: string
  selector?: string
  value?: string
  fields?: Record<string, string>
  timeout?: number
}

export interface BrowserExecutionResult {
  success: boolean
  result?: {
    url: string
    title?: string
    submitted?: boolean
    fieldsFilled?: Record<string, string>
    screenshot?: string // Base64 encoded
    actions?: Array<{ type: string; selector?: string; success: boolean }>
  }
  error?: string
  requiresApproval?: boolean
  screenshot?: string
}

/**
 * Execute browser action using Playwright
 */
export async function executeBrowserAction(
  context: BrowserOperatorContext,
  action: BrowserAction
): Promise<BrowserExecutionResult> {
  const supabase = createServiceClient()

  // Check if Playwright is available
  let playwright: any
  try {
    playwright = await import('playwright')
  } catch (error) {
    return {
      success: false,
      error: 'Playwright not available. Please install: npm install playwright',
      requiresApproval: false,
    }
  }

  // Check if user has ELITE plan (browser execution requires ELITE)
  const { getUserPlan } = await import('./plans')
  const plan = await getUserPlan(context.userId)

  if (plan.planTier !== 'ELITE') {
    return {
      success: false,
      error: 'Browser execution requires ELITE plan',
      requiresApproval: false,
    }
  }

  // Emit event: browser action starting
  await emitEvent(context.runId, context.goalId, {
    kind: 'plan_step_started',
    message: `Executing browser action: ${action.type}`,
    data: {
      stepId: context.stepId,
      actionType: action.type,
      url: action.url,
    },
  })

  let browser: any = null
  let page: any = null
  const actions: Array<{ type: string; selector?: string; success: boolean }> = []

  try {
    // Launch browser (headless for production)
    browser = await playwright.chromium.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    })

    const browserContext = await browser.newContext({
      viewport: { width: 1280, height: 720 },
    })

    page = await browserContext.newPage()

    // Navigate if URL provided
    if (action.url) {
      await emitEvent(context.runId, context.goalId, {
        kind: 'info',
        message: `Navigating to ${action.url}`,
        data: { stepId: context.stepId, url: action.url },
      })

      await page.goto(action.url, { waitUntil: 'networkidle', timeout: action.timeout || 30000 })
      actions.push({ type: 'navigate', success: true })
    }

    // Execute action based on type (hoist so screenshot/verify can use it)
    let actionRecordId: string | undefined
    switch (action.type) {
      case 'fill':
        if (!action.fields) {
          throw new Error('Fields required for fill action')
        }

        for (const [selector, value] of Object.entries(action.fields)) {
          try {
            await page.waitForSelector(selector, { timeout: 10000 })
            await page.fill(selector, value)
            actions.push({ type: 'fill', selector, success: true })

            await emitEvent(context.runId, context.goalId, {
              kind: 'info',
              message: `Filled field: ${selector}`,
              data: { stepId: context.stepId, selector },
            })
          } catch (error: any) {
            actions.push({ type: 'fill', selector, success: false })
            throw new Error(`Failed to fill ${selector}: ${error.message}`)
          }
        }
        break

      case 'click':
        if (!action.selector) {
          throw new Error('Selector required for click action')
        }

        // PHASE 1: Create action record for real-world changes (clicks that cause changes)
        try {
          const { createActionRecord } = await import('@/lib/trust/action-records')
          const actionType = determineActionTypeFromClick(action.selector, action.url || '')
          
          if (actionType) {
            const url = action.url || context.url || page?.url() || ''
            const domain = url ? new URL(url).hostname : 'unknown'
            const actionRecord = await createActionRecord(context.runId, context.userId, {
              goalId: context.goalId,
              domain,
              actionType,
              actionDescription: `Clicked ${action.selector} on ${domain}`,
              confidenceLevel: 'very_likely',
              proofJson: {
                url: url,
                selector: action.selector,
              },
            })
            actionRecordId = actionRecord.id
          }
        } catch (error: any) {
          // Non-critical - log but continue
          console.error('Failed to create action record:', error)
        }

        await page.waitForSelector(action.selector, { timeout: 10000 })
        await page.click(action.selector)
        actions.push({ type: 'click', selector: action.selector, success: true })

        await emitEvent(context.runId, context.goalId, {
          kind: 'info',
          message: `Clicked: ${action.selector}`,
          data: { stepId: context.stepId, selector: action.selector },
        })
        break

      case 'submit':
        // PHASE 2: Policy Brain - Make decision before action
        try {
          const { makeDecision } = await import('@/lib/policy/decision-engine')
          const url = action.url || context.url || page?.url() || ''
          const domain = url ? new URL(url).hostname : 'unknown'
          
          const decision = await makeDecision({
            userId: context.userId,
            category: 'payments', // Form submissions are typically payments
            domain,
            actionType: 'submit_form',
            riskLevel: 'medium',
            confidence: 'very_likely',
            reversible: true,
            isNewDomain: false, // TODO: Check if domain is new
          })

          if (decision.decision === 'do_not_execute') {
            await emitEvent(context.runId, context.goalId, {
              kind: 'execution_paused',
              message: `Policy: ${decision.reason}`,
              data: { stepId: context.stepId, reason: decision.reason },
            }, context.userId)
            throw new Error(`Policy prevents execution: ${decision.reason}`)
          }

          if (decision.decision === 'ask_user') {
            // PHASE 4: Show risk preview before high-impact actions
            const { showRiskPreview } = await import('@/lib/trust/risk-preview')
            const preview = await showRiskPreview(
              context.runId,
              context.userId,
              'submit_form',
              url || 'unknown',
              { selector: action.selector }
            )

            if (!preview.approved) {
              // User needs to approve - pause execution
              await emitEvent(context.runId, context.goalId, {
                kind: 'execution_paused',
                message: 'Please review the risk preview before we proceed',
                data: { stepId: context.stepId, previewId: preview.previewId },
              }, context.userId)
              throw new Error('Risk preview requires approval')
            }

            // PHASE 3: Record approval for learning
            const { recordApproval } = await import('@/lib/policy/learning-adjustments')
            await recordApproval(context.userId, 'payments', 'submit_form')
          } else {
            // Auto-execute - policy allows it
            // PHASE 3: Record auto-execution for learning
            const { recordApproval } = await import('@/lib/policy/learning-adjustments')
            await recordApproval(context.userId, 'payments', 'submit_form')
          }
        } catch (error: any) {
          if (error.message === 'Risk preview requires approval' || error.message.includes('Policy prevents')) {
            throw error // Re-throw approval requirement
          }
          // Non-critical - log but continue
          console.error('Failed to check policy or show risk preview:', error)
        }

        // PHASE 1: Create action record for real-world change
        try {
          const { createActionRecord } = await import('@/lib/trust/action-records')
          const url = action.url || context.url || page?.url() || ''
          const domain = url ? new URL(url).hostname : 'unknown'
          const actionRecord = await createActionRecord(context.runId, context.userId, {
            goalId: context.goalId,
            domain,
            actionType: 'submit_form',
            actionDescription: `Submitted form on ${domain}`,
            confidenceLevel: 'very_likely',
            proofJson: {
              url: url,
              selector: action.selector,
            },
          })
          actionRecordId = actionRecord.id
        } catch (error: any) {
          // Non-critical - log but continue
          console.error('Failed to create action record:', error)
        }

        if (action.selector) {
          await page.waitForSelector(action.selector, { timeout: 10000 })
          await page.click(action.selector)
        } else {
          // Try to find and click submit button
          await page.keyboard.press('Enter')
        }

        // Wait for navigation or form submission
        await page.waitForTimeout(2000)
        actions.push({ type: 'submit', success: true })

        await emitEvent(context.runId, context.goalId, {
          kind: 'result',
          message: 'Form submitted',
          data: { stepId: context.stepId, url: page.url() },
        })
        break

      case 'wait':
        await page.waitForTimeout(action.timeout || 2000)
        actions.push({ type: 'wait', success: true })
        break

      case 'screenshot':
        // Screenshot is taken below
        break
    }

    // Take screenshot
    const screenshot = await page.screenshot({ type: 'png', fullPage: false })
    const screenshotBase64 = screenshot.toString('base64')

    // PHASE 1: Verify action and create explanation
    if (actionRecordId) {
      try {
        const { verifyAction } = await import('@/lib/trust/action-records')
        const { generateExplanation } = await import('@/lib/trust/explanation-engine')
        
        // Verify action with proof
        await verifyAction(actionRecordId, {
          screenshot: screenshotBase64,
          url: page.url(),
          timestamp: new Date().toISOString(),
        })

        // Generate human-readable explanation
        const url = action.url || context.url || page?.url() || ''
        const domain = url ? new URL(url).hostname : 'unknown'
        await generateExplanation(actionRecordId, context.userId, {
          actionType: 'submit_form',
          actionDescription: `Submitted form on ${domain}`,
          domain,
          proofJson: {
            screenshot: screenshotBase64,
            url: url,
          },
        })
      } catch (error: any) {
        // Non-critical - log but continue
        console.error('Failed to verify action or generate explanation:', error)
        
        // PHASE 6: Enter recovery mode if verification fails
        if (actionRecordId) {
          try {
            const { enterRecoveryMode } = await import('@/lib/trust/recovery-engine')
            await enterRecoveryMode(actionRecordId, context.userId, error.message || 'Verification failed')
          } catch (recoveryError) {
            console.error('Failed to enter recovery mode:', recoveryError)
          }
        }
      }
    }

    // Store screenshot in database (optional - table might not exist)
    try {
      await supabase.from('execution_screenshots').insert({
        goal_id: context.goalId,
        run_id: context.runId,
        step_id: context.stepId,
        user_id: context.userId,
        screenshot_data: screenshotBase64,
        url: page.url(),
        created_at: new Date().toISOString(),
      })
    } catch (screenshotError) {
      // Table might not exist, that's ok
      console.warn('Could not store screenshot in database:', screenshotError)
    }

    // Get page info
    const pageTitle = await page.title()
    const currentUrl = page.url()

    // Emit completion event
    await emitEvent(context.runId, context.goalId, {
      kind: 'plan_step_completed',
      message: `Browser action completed: ${action.type}`,
      data: {
        stepId: context.stepId,
        actionType: action.type,
        url: currentUrl,
        title: pageTitle,
        actionsCount: actions.length,
      },
    })

    return {
      success: true,
      result: {
        url: currentUrl,
        title: pageTitle,
        submitted: action.type === 'submit',
        fieldsFilled: action.fields,
        screenshot: screenshotBase64,
        actions,
      },
      screenshot: screenshotBase64,
    }
  } catch (error: any) {
    // Take screenshot on error
    let errorScreenshot: string | undefined
    try {
      if (page) {
        const screenshot = await page.screenshot({ type: 'png' })
        errorScreenshot = screenshot.toString('base64')
      }
    } catch (screenshotError) {
      // Ignore screenshot errors
    }

    // Emit error event
    await emitEvent(context.runId, context.goalId, {
      kind: 'error',
      message: `Browser action failed: ${error.message}`,
      data: {
        stepId: context.stepId,
        actionType: action.type,
        error: error.message,
        actions,
      },
    })

    return {
      success: false,
      error: error.message || 'Browser action failed',
      screenshot: errorScreenshot,
    }
  } finally {
    // Clean up
    try {
      if (page) await page.close()
      if (browser) await browser.close()
    } catch (cleanupError) {
      console.error('Error cleaning up browser:', cleanupError)
    }
  }
}

/**
 * Fill and submit form (convenience function)
 */
export async function fillAndSubmitForm(
  context: BrowserOperatorContext,
  url: string,
  fields: Record<string, string>,
  submitSelector?: string
): Promise<BrowserExecutionResult> {
  // Navigate
  const navigateResult = await executeBrowserAction(context, {
    type: 'navigate',
    url,
  })

  if (!navigateResult.success) {
    return navigateResult
  }

  // Fill fields
  const fillResult = await executeBrowserAction(context, {
    type: 'fill',
    url,
    fields,
  })

  if (!fillResult.success) {
    return fillResult
  }

  // Submit
  return await executeBrowserAction(context, {
    type: 'submit',
    url,
    selector: submitSelector,
  })
}

/** Stub used by autonomous/access-recovery and related flows; navigate, snapshot, fill, click. */
export const browserOperator = {
  async navigate(url: string, opts?: { waitFor?: string; timeout?: number }) {
    return executeBrowserAction(
      { goalId: '', runId: '', userId: '', stepId: '' },
      { type: 'navigate', url, timeout: opts?.timeout }
    )
  },
  async snapshot(): Promise<{ elements?: unknown[] }> {
    return { elements: [] }
  },
  async fill(_selector: string, _value: string): Promise<void> {
    // Stub: real impl would use executeBrowserAction with type 'fill'
  },
  async click(_element: unknown): Promise<void> {
    // Stub: real impl would use executeBrowserAction with type 'click'
  },
}
