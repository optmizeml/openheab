/**
 * UNIVERSAL LOGIN ORCHESTRATION — SECTION 4.4: Anti-destructive rules
 * Hard block destructive actions. Require Policy Brain approval for high-risk actions.
 */

import { checkPolicyBeforeEscalation } from './policy-integration'
import type { PersistentCase } from './types'

const DESTRUCTIVE_PATTERNS = [
  'delete account',
  'close account',
  'permanently delete',
  'irreversible',
  'cannot be undone',
]

const HIGH_RISK_ACTIONS = [
  'cancel_subscription',
  'request_refund',
  'remove_payment_method',
  'change_contract',
  'negotiate_vendor',
]

/**
 * Check if action text matches destructive patterns (hard block).
 */
export function isDestructiveAction(actionText: string): boolean {
  const lower = actionText.toLowerCase()
  return DESTRUCTIVE_PATTERNS.some((pattern) => lower.includes(pattern))
}

/**
 * Check if goal type requires Policy Brain approval.
 */
export function requiresPolicyApproval(goalType: string): boolean {
  return HIGH_RISK_ACTIONS.includes(goalType)
}

/**
 * Before executing action, check if destructive or requires approval.
 */
export async function checkActionSafety(
  persistentCase: PersistentCase,
  actionText: string,
  goalType: string
): Promise<{ allowed: boolean; requiresApproval: boolean; reason?: string }> {
  if (isDestructiveAction(actionText)) {
    return { allowed: false, requiresApproval: false, reason: 'Destructive action blocked' }
  }

  if (requiresPolicyApproval(goalType)) {
    const allowed = await checkPolicyBeforeEscalation(persistentCase, goalType)
    return { allowed, requiresApproval: true, reason: allowed ? undefined : 'Policy Brain approval required' }
  }

  return { allowed: true, requiresApproval: false }
}
