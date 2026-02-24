/**
 * Assist mode routing: when user preference is "Assist me", force PREPARE-first:
 * produce plan + preview + approval request; do NOT enqueue execution until approval.
 */

import type { UserExecutionMode } from './execution-policy'

/** Router output shape (mode + execution-capable) */
export interface RouterOutputForAssist {
  mode: string
  domain?: string
  actionability?: string
  confidence?: { score?: number }
}

/**
 * Returns true when we should show plan + approval only (no auto execution).
 * Use when: user preference is Assist AND intent is execution-capable (EXECUTE mode).
 */
export function shouldAssistPlanOnly(
  userPreference: UserExecutionMode,
  routerOutput: RouterOutputForAssist | null
): boolean {
  if (userPreference !== 'assist') return false
  if (!routerOutput) return false
  const mode = (routerOutput.mode || '').toUpperCase()
  return mode === 'EXECUTE'
}
