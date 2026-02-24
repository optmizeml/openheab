/**
 * Browser Execution Capability
 * Real browser automation using Playwright
 * Handles form filling, submissions, and account setup
 * 
 * Phase 2: Enhanced with full Playwright implementation
 */

import { createClient } from '@/lib/supabase/server'
import { executeBrowserAction as executeBrowserActionPlaywright, fillAndSubmitForm } from './browser-operator'

export interface BrowserAction {
  type: 'fill' | 'click' | 'submit' | 'navigate' | 'wait'
  selector?: string
  value?: string
  url?: string
  fields?: Record<string, string>
}

export interface BrowserExecutionResult {
  success: boolean
  result?: {
    url: string
    title?: string
    submitted?: boolean
    fieldsFilled?: Record<string, string>
    screenshot?: string
    actions?: Array<{ type: string; selector?: string; success: boolean }>
  }
  error?: string
  requiresApproval?: boolean
  approvalReason?: string
  screenshot?: string
}

/**
 * Check if browser execution is available
 */
export async function checkBrowserExecution(userId: string): Promise<{
  available: boolean
  requiresApproval: boolean
  reason?: string
}> {
  const { getUserPlan } = await import('./plans')
  const plan = await getUserPlan(userId)

  // Browser execution requires ELITE or ENTERPRISE
  if (plan.planTier === 'FREE' || plan.planTier === 'PRO') {
    return {
      available: false,
      requiresApproval: false,
      reason: 'Browser execution requires ELITE plan',
    }
  }

  // Check if Playwright is available
  try {
    const playwright = await import('playwright')
    return {
      available: true,
      requiresApproval: true, // Always require approval for browser actions
      reason: 'Browser actions require approval for safety',
    }
  } catch (error) {
    return {
      available: false,
      requiresApproval: false,
      reason: 'Playwright not available',
    }
  }
}

/**
 * Execute browser action with approval gate
 * Phase 2: Full Playwright implementation
 */
export async function executeBrowserAction(
  context: {
    goalId: string
    runId: string
    userId: string
    stepId: string
  },
  action: BrowserAction
): Promise<BrowserExecutionResult> {
  const supabase = await createClient()

  // Check availability
  const check = await checkBrowserExecution(context.userId)
  if (!check.available) {
    return {
      success: false,
      error: check.reason || 'Browser execution not available',
    }
  }

  // Phase 2: Execute with Playwright (if available and approved)
  // For high-risk actions, still require approval
  const isHighRisk = action.type === 'submit' || action.type === 'click'

  if (isHighRisk && check.requiresApproval) {
    // Log action for approval
    await supabase.from('execution_audit').insert({
      goal_id: context.goalId,
      run_id: context.runId,
      user_id: context.userId,
      action_type: 'approval_requested',
      capability: 'browser',
      decision: 'pending_approval',
      params: action,
      risk_level: 'sensitive',
    })

    return {
      success: false,
      requiresApproval: true,
      approvalReason: 'High-risk browser actions require approval for safety',
    }
  }

  // Execute with Playwright
  return await executeBrowserActionPlaywright(
    {
      goalId: context.goalId,
      runId: context.runId,
      userId: context.userId,
      stepId: context.stepId,
    },
    action
  )
}

/**
 * Fill form fields (with approval)
 * Phase 2: Uses Playwright implementation
 */
export async function fillForm(
  context: {
    goalId: string
    runId: string
    userId: string
    stepId: string
  },
  url: string,
  fields: Record<string, string>
): Promise<BrowserExecutionResult> {
  return executeBrowserAction(context, {
    type: 'fill',
    url,
    fields,
  })
}

/**
 * Submit form (with approval)
 * Phase 2: Uses Playwright implementation
 */
export async function submitForm(
  context: {
    goalId: string
    runId: string
    userId: string
    stepId: string
  },
  url: string,
  submitSelector?: string
): Promise<BrowserExecutionResult> {
  return executeBrowserAction(context, {
    type: 'submit',
    url,
    selector: submitSelector,
  })
}

/**
 * Fill and submit form (convenience function)
 * Phase 2: Full Playwright implementation
 */
export async function fillAndSubmitFormAction(
  context: {
    goalId: string
    runId: string
    userId: string
    stepId: string
  },
  url: string,
  fields: Record<string, string>,
  submitSelector?: string
): Promise<BrowserExecutionResult> {
  return await fillAndSubmitForm(
    {
      goalId: context.goalId,
      runId: context.runId,
      userId: context.userId,
      stepId: context.stepId,
    },
    url,
    fields,
    submitSelector
  )
}
