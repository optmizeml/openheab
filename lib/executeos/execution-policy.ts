/**
 * Execution Policy
 * Central policy for determining execution modes
 * Default: EXECUTE-FIRST
 * Enforces plan-based execution caps
 * User preference (Assist me / Execute for me) drives require-per-step approval.
 */

import { createClient } from '@/lib/supabase/server'
import { getOperationalProfile } from '@/lib/profile/get-profile'
import { checkCapability, CapabilityStatus } from './capabilities'
import { canExecuteEmail, canExecuteAction } from './plans'
import { checkNegativeIntelligence, NegativeIntelligenceCheck } from './negative-intelligence'

export type ExecutionMode = 'execute' | 'assisted_execute' | 'browser_operator' | 'ask_user' | 'simulate_with_output'

/** User-facing execution mode from user_preferences.execution_mode */
export type UserExecutionMode = 'assist' | 'execute'

export interface ExecutionPolicyPreference {
  mode: UserExecutionMode
  autoExecuteBrowser: boolean
  requirePerStepConfirmation: boolean
  defaultPlanAndAsk: boolean
}

/**
 * Get execution policy from user preference (Assist me vs Execute for me).
 * Assist: always emit execution_preview + require explicit Approve before irreversible steps.
 * Execute: auto-execute when permissions allow; pause only on CAPTCHA/2FA/confirm_payment/pair_browser.
 */
export async function getExecutionPolicy(
  userId: string,
  _threadId?: string | null
): Promise<ExecutionPolicyPreference> {
  try {
    const supabase = await createClient()
    const { data: prefs } = await supabase
      .from('user_preferences')
      .select('execution_mode')
      .eq('user_id', userId)
      .maybeSingle()
    const mode = (prefs?.execution_mode as UserExecutionMode) || 'execute'
    if (mode === 'assist') {
      return {
        mode: 'assist',
        autoExecuteBrowser: false,
        requirePerStepConfirmation: true,
        defaultPlanAndAsk: true,
      }
    }
    return {
      mode: 'execute',
      autoExecuteBrowser: true,
      requirePerStepConfirmation: false,
      defaultPlanAndAsk: false,
    }
  } catch {
    return {
      mode: 'execute',
      autoExecuteBrowser: true,
      requirePerStepConfirmation: false,
      defaultPlanAndAsk: false,
    }
  }
}

export interface ExecutionPolicyDecision {
  mode: ExecutionMode
  reason: string
  requiredIntegration?: string
  userActionRequired?: string
  canProceed: boolean
  upgradeRequired?: boolean
  planTier?: string
  capExceeded?: {
    type: 'email' | 'exec'
    current: number
    limit: number
  }
}

export interface ExecutionContext {
  goalId: string
  runId: string
  userId: string
  stepId: string
  capability: string
  riskLevel?: 'safe' | 'sensitive' | 'forbidden'
  isIrreversible?: boolean
  domain?: string
}

/** True if capability performs a real-world side effect (browser, email, calendar, etc.) */
function isSideEffectCapability(capability: string): boolean {
  const c = capability.toLowerCase()
  return (
    c.includes('browser') ||
    c.includes('email.send') ||
    c.includes('calendar.') ||
    c.includes('messaging.send') ||
    c.includes('sms.send') ||
    c === 'open_world'
  )
}

// Helper function to infer category from capability
function inferCategoryFromCapability(capability: string): import('@/lib/policy/user-policy').PolicyCategory | null {
  const capLower = capability.toLowerCase()
  
  if (capLower.includes('subscription') || capLower.includes('cancel')) {
    return 'subscriptions'
  }
  if (capLower.includes('refund')) {
    return 'refunds'
  }
  if (capLower.includes('invoice') || capLower.includes('receipt') || capLower.includes('download')) {
    return 'invoices'
  }
  if (capLower.includes('payment') || capLower.includes('charge') || capLower.includes('stripe')) {
    return 'payments'
  }
  if (capLower.includes('account')) {
    return 'accounts'
  }
  if (capLower.includes('email') || capLower.includes('send') || capLower.includes('message')) {
    return 'communication'
  }
  
  return null
}

/**
 * Determine execution mode for a step
 * Policy: EXECUTE-FIRST
 * 
 * Rules:
 * 0. Check execution caps (email/exec) → PAUSE if exceeded
 * 1. If capability available → EXECUTE
 * 2. If integration missing → PAUSE (ask_user to connect)
 * 3. If high-risk/irreversible → ask_user (require approval)
 * 4. If impossible to execute and no user action can unblock → SIMULATE
 */
export async function determineExecutionMode(
  context: ExecutionContext
): Promise<ExecutionPolicyDecision> {
  const { capability, riskLevel, isIrreversible, userId } = context

  // Rule 0: Check execution caps BEFORE checking capability
  const isEmailAction = capability === 'email.send'
  const isExecAction = capability !== 'email.send' && capability !== 'email.draft' && capability !== 'content.generate'

  if (isEmailAction) {
    const emailCheck = await canExecuteEmail(userId)
    if (!emailCheck.allowed) {
      return {
        mode: 'ask_user',
        reason: emailCheck.reason || 'Daily email cap reached',
        canProceed: false,
        upgradeRequired: true,
        planTier: emailCheck.plan.planTier,
        capExceeded: {
          type: 'email',
          current: emailCheck.current.emailCount,
          limit: emailCheck.plan.dailyEmailCap,
        },
        userActionRequired: `Upgrade to ${emailCheck.plan.planTier === 'FREE' ? 'PRO' : 'ELITE'} to continue`,
      }
    }
  } else if (isExecAction) {
    const execCheck = await canExecuteAction(userId)
    if (!execCheck.allowed) {
      return {
        mode: 'ask_user',
        reason: execCheck.reason || 'Daily execution cap reached',
        canProceed: false,
        upgradeRequired: true,
        planTier: execCheck.plan.planTier,
        capExceeded: {
          type: 'exec',
          current: execCheck.current.execCount,
          limit: execCheck.plan.dailyExecCap,
        },
        userActionRequired: `Upgrade to ${execCheck.plan.planTier === 'FREE' ? 'PRO' : 'ELITE'} to continue`,
      }
    }
  }

  // Rule 1: Check if capability is available
  const capabilityStatus = await checkCapability(capability as any, userId, context)

  // Rule 1.5: Check negative intelligence (forbid stupid actions)
  // Get responsibility ID from goal if available
  try {
    const { createClient } = await import('@/lib/supabase/server')
    const supabase = await createClient()
    const { data: goal } = await supabase
      .from('goals')
      .select('id')
      .eq('id', context.goalId)
      .single()

    if (goal) {
      // Try to find responsibility for this goal
      const { data: responsibility } = await supabase
        .from('responsibilities')
        .select('id')
        .eq('goal_id', context.goalId)
        .single()

      if (responsibility) {
        const negativeCheck = await checkNegativeIntelligence(responsibility.id, {
          type: context.capability,
          description: `Execute ${context.capability} for step ${context.stepId}`,
          parameters: {},
        })

        if (!negativeCheck.allowed) {
          return {
            mode: 'ask_user',
            reason: negativeCheck.reason || 'Action forbidden by negative intelligence',
            canProceed: false,
            userActionRequired: negativeCheck.reason || 'This action is not allowed',
          }
        }
      }
    }
  } catch (error) {
    // If negative intelligence check fails, continue (don't block execution)
    console.warn('Negative intelligence check failed:', error)
  }

  // Rule 1.7: User preference "Assist me" → require explicit approval for any irreversible/side-effect step
  const userPolicy = await getExecutionPolicy(userId)
  if (userPolicy.mode === 'assist' && (isIrreversible || isSideEffectCapability(capability))) {
    return {
      mode: 'ask_user',
      reason: 'Assist mode: approve each step before I run it',
      canProceed: false,
      userActionRequired: 'Approve this action to continue',
    }
  }

  // Rule 2: High-risk or irreversible actions require approval (when in Execute mode)
  if (riskLevel === 'forbidden') {
    return {
      mode: 'ask_user',
      reason: 'Action is forbidden by policy',
      canProceed: false,
      userActionRequired: 'This action cannot be executed automatically',
    }
  }

  // PHASE 2: Policy Brain - Check user policy before making decision
  try {
    const { makeDecision } = await import('@/lib/policy/decision-engine')
    const category = inferCategoryFromCapability(capability)
    
    if (category) {
      const decision = await makeDecision({
        userId,
        category,
        domain: context.domain || 'unknown',
        actionType: capability,
        riskLevel: (riskLevel as string | undefined) === 'forbidden' ? 'critical' : riskLevel === 'sensitive' ? 'high' : 'medium',
        confidence: 'very_likely', // TODO: Get actual confidence from router
        reversible: !isIrreversible,
        isNewDomain: false, // TODO: Check if domain is new
      })

      if (decision.decision === 'do_not_execute') {
        return {
          mode: 'ask_user',
          reason: `Policy: ${decision.reason}`,
          canProceed: false,
          userActionRequired: `Policy prevents this action: ${decision.reason}`,
        }
      }

      if (decision.decision === 'ask_user') {
        return {
          mode: 'ask_user',
          reason: `Policy: ${decision.reason}`,
          canProceed: false,
          userActionRequired: `Policy requires approval: ${decision.reason}`,
        }
      }

      // decision.decision === 'auto_execute' - continue with normal flow
    }
  } catch (error: any) {
    // Non-critical - log but continue with normal policy
    console.error('Failed to check policy brain:', error)
  }

  // Profile: risk_tolerance + approval_policy affect approval requirements
  const profile = await getOperationalProfile(userId)
  const rt = profile.risk_tolerance
  const paymentsRequireApproval = profile.approval_policy?.payments !== false

  // Payments: always require approval if approval_policy.payments
  if (paymentsRequireApproval && (capability.includes('payment') || capability.includes('stripe'))) {
    return {
      mode: 'ask_user',
      reason: 'Payments require your approval',
      canProceed: false,
      userActionRequired: 'Approve this payment to continue',
    }
  }

  // Sensitive / irreversible: low risk_tolerance always requires approval; high may allow
  if (isIrreversible || riskLevel === 'sensitive') {
    if (rt === 'low') {
      return {
        mode: 'ask_user',
        reason: 'Low risk tolerance: approve this action',
        canProceed: false,
        userActionRequired: 'Approve this action to continue',
      }
    }
    if (rt === 'high' && !isIrreversible && riskLevel === 'sensitive') {
      // High risk tolerance: allow sensitive (non-irreversible) without approval
      // Fall through to capability check
    } else {
      return {
        mode: 'ask_user',
        reason: 'Action requires approval (high-risk or irreversible)',
        canProceed: false,
        userActionRequired: 'Approve this action to continue',
      }
    }
  }

  // Rule 3: If capability is available → EXECUTE
  if (capabilityStatus.available) {
    return {
      mode: 'execute',
      reason: 'Capability available and ready',
      canProceed: true,
    }
  }

  // Rule 4: If integration missing but can be connected → PAUSE (ask_user)
  if (capabilityStatus.requiresIntegration && !capabilityStatus.integrationConnected) {
    return {
      mode: 'ask_user',
      reason: `Integration required: ${capabilityStatus.requiresIntegration}`,
      requiredIntegration: capabilityStatus.requiresIntegration,
      canProceed: false,
      userActionRequired: `Connect ${capabilityStatus.requiresIntegration} to continue`,
    }
  }

  // Rule 5: If cannot execute and cannot be unblocked → SIMULATE_WITH_OUTPUT
  if (capabilityStatus.canSimulate) {
    return {
      mode: 'simulate_with_output',
      reason: 'Capability not available, generating realistic output',
      canProceed: true,
    }
  }

  // Fallback: Cannot execute or simulate
  return {
    mode: 'ask_user',
    reason: 'Action cannot be executed automatically',
    canProceed: false,
    userActionRequired: 'Manual intervention required',
  }
}

/**
 * Check if execution should be paused
 */
export function shouldPauseExecution(decision: ExecutionPolicyDecision): boolean {
  return !decision.canProceed || 
         decision.mode === 'ask_user' || 
         decision.mode === 'assisted_execute' ||
         decision.mode === 'browser_operator'
}

/**
 * Get user action CTA for blocked execution
 */
export function getUserActionCTA(decision: ExecutionPolicyDecision): string | null {
  if (decision.mode !== 'ask_user' || decision.canProceed) {
    return null
  }

  if (decision.requiredIntegration) {
    return `Connect ${decision.requiredIntegration}`
  }

  if (decision.userActionRequired) {
    return decision.userActionRequired
  }

  return 'Action required'
}
