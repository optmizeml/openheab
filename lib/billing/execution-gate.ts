/**
 * Launch Monetization: execution gate.
 * Server-side only. Verify plan/credits before run; record usage on completion.
 * No client trust. Blocked run never executes step loop; emits pause with upgrade CTA.
 */

import { getUserPlan } from './plans'
import { getEntitlements } from './plan-entitlements'
import { getCreditsBalance, getCreditsCost, deductCredits } from './credits'
import { createClient } from '@/lib/supabase/server'
import type { SelectedAction } from '@/lib/executeos/action-selector'

export type PlanTier = 'FREE' | 'PRO' | 'ELITE'

/** Action kind from run metadata → billing action type for cost lookup */
function actionKindToBillingType(kind: string): string {
  switch (kind) {
    case 'create_content':
      return 'content.generate'
    case 'research':
      return 'content.generate'
    case 'recommend_options':
      return 'content.generate'
    case 'automate_browser':
      return 'browser.submit'
    case 'workflow':
      return 'plan.generate'
    case 'execute_known_capability':
      return 'connector.send'
    case 'clarify':
      return 'content.generate'
    default:
      return 'content.generate'
  }
}

/** Requires browser entitlement */
function requiresBrowser(kind: string): boolean {
  return kind === 'automate_browser'
}

/** Requires connector entitlement */
function requiresConnector(kind: string): boolean {
  return kind === 'workflow' || kind === 'execute_known_capability'
}

export interface ExecutionGateResult {
  allowed: boolean
  reason?: string
  upgradeRequired?: boolean
  creditsRequired?: number
  creditsRemaining?: number
  suggestedNextAction?: string
  connectorId?: string
  billingUnavailable?: boolean
}

/**
 * Check if user can start this run (plan + credits + daily limits).
 * Call before execution step loop. Does NOT deduct; deduction on completion.
 * Returns suggestedNextAction and connectorId when relevant for UI.
 */
export async function checkExecutionAllowed(
  userId: string,
  selectedAction: SelectedAction | null
): Promise<ExecutionGateResult> {
  const plan = await getUserPlan(userId)
  const entitlements = getEntitlements(plan.tier)
  const kind = selectedAction?.kind ?? 'create_content'

  // Clarify never executes; allow
  if (kind === 'clarify') {
    return { allowed: true }
  }

  // Circuit breaker: billing write failures (checked via getBillingCircuitOpen)
  const { getBillingCircuitOpen } = await import('./billing-circuit')
  const circuit = await getBillingCircuitOpen(userId)
  if (circuit.open) {
    return {
      allowed: false,
      reason: 'Billing temporarily unavailable. Try again shortly.',
      billingUnavailable: true,
      suggestedNextAction: 'Retry',
    }
  }

  // PHASE 1: Check entitlements from database (new system)
  const { canStartExecution } = await import('./runtime-checks')
  const executionCheck = await canStartExecution(userId)
  if (!executionCheck.allowed) {
    return {
      allowed: false,
      reason: executionCheck.reason || "You've hit your limit. Upgrade to continue.",
      upgradeRequired: true,
      suggestedNextAction: 'Upgrade',
    }
  }

  // Browser/connector gated by entitlements (legacy check for backward compatibility)
  if (requiresBrowser(kind) && !entitlements.allowBrowser) {
    return {
      allowed: false,
      reason: "You've hit your limit. Upgrade to continue.",
      upgradeRequired: true,
      suggestedNextAction: 'Upgrade',
    }
  }
  if (requiresConnector(kind) && !entitlements.allowConnectors) {
    const connectorId = selectedAction && 'capabilityId' in selectedAction ? (selectedAction as { capabilityId: string }).capabilityId : undefined
    return {
      allowed: false,
      reason: "You've hit your limit. Upgrade to continue.",
      upgradeRequired: true,
      suggestedNextAction: 'Upgrade',
      connectorId: connectorId ?? 'connector',
    }
  }

  const billingType = actionKindToBillingType(kind)
  const cost = getCreditsCost(billingType)
  const balance = await getCreditsBalance(userId)

  if (balance.creditsRemaining < cost) {
    return {
      allowed: false,
      reason: "You've hit your limit. Upgrade to continue.",
      upgradeRequired: plan.tier === 'FREE',
      creditsRequired: cost,
      creditsRemaining: balance.creditsRemaining,
      suggestedNextAction: 'Upgrade',
    }
  }

  // Daily execution cap from entitlements
  const supabase = await createClient()
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const { data: goalsToday } = await supabase
    .from('goals')
    .select('id')
    .eq('user_id', userId)
  const goalIds = (goalsToday ?? []).map((g: { id: string }) => g.id)
  let runCount = 0
  if (goalIds.length > 0) {
    const { count } = await supabase
      .from('execution_runs')
      .select('*', { count: 'exact', head: true })
      .in('goal_id', goalIds)
      .gte('started_at', today.toISOString())
    runCount = count ?? 0
  }

  if (runCount >= entitlements.runsPerDay) {
    return {
      allowed: false,
      reason: "You've hit your limit. Upgrade to continue.",
      upgradeRequired: true,
      suggestedNextAction: 'Upgrade',
    }
  }

  return { allowed: true }
}

/**
 * Record run usage and deduct credits. Call once when run completes (execution_completed).
 * Durable: writes to credits_ledger. On failure: record failure for circuit breaker,
 * captureException (Sentry if available), append internal event for diagnosis.
 */
export async function recordRunUsage(
  userId: string,
  runId: string,
  goalId: string,
  selectedAction: SelectedAction | null
): Promise<{ success: boolean; error?: string }> {
  const kind = selectedAction?.kind ?? 'create_content'
  if (kind === 'clarify') return { success: true }

  const billingType = actionKindToBillingType(kind)
  const cost = getCreditsCost(billingType)
  if (cost <= 0) return { success: true }

  try {
    const result = await deductCredits(
      userId,
      cost,
      `Run ${runId} (${billingType})`,
      runId
    )
    if (result.success) return { success: true }
    await onBillingWriteFailure(userId, runId, goalId, result.error ?? 'Unknown billing error')
    return { success: false, error: result.error }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    await onBillingWriteFailure(userId, runId, goalId, message)
    return { success: false, error: message }
  }
}

async function onBillingWriteFailure(
  userId: string,
  runId: string,
  goalId: string,
  errorMessage: string
): Promise<void> {
  const { recordBillingWriteFailure } = await import('./billing-circuit')
  await recordBillingWriteFailure(userId)
  try {
    const { captureException } = await import('@/lib/utils/sentry-integration')
    captureException(new Error(`Billing write failed: ${errorMessage}`), {
      tags: { runId, goalId, userId },
    })
  } catch {
    // Sentry optional
  }
  try {
    const { createClient } = await import('@/lib/supabase/server')
    const supabase = await createClient()
    await supabase.from('execution_events').insert({
      run_id: runId,
      goal_id: goalId,
      kind: 'info',
      message: 'Billing write failed (internal)',
      data_json: { type: 'billing_write_failed', runId, goalId, userId, error: errorMessage },
    })
  } catch {
    // Append-only diagnostic best-effort
  }
}
