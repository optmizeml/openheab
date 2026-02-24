/**
 * PLAN VALIDATION LAYER
 * 
 * Validates agent-proposed plans before they are used.
 * If invalid, falls back to existing computeExecutionPlan.
 */

import type { PlannerOutput } from './planner'
import type { ExecutionPlanStep } from '@/lib/execution/plan/plan-engine'
import { createHash } from 'crypto'

export interface ValidationResult {
  valid: boolean
  reason?: string
  filteredSteps?: ExecutionPlanStep[]
}

const MAX_STEPS = 30

/**
 * Validate proposed plan from agent planner.
 */
export function validateProposedPlan(
  proposal: PlannerOutput,
  allowedActionKeys: Set<string>,
  nonDestructiveOnly: boolean
): ValidationResult {
  // Check 1: Max steps
  if (proposal.proposedSteps.length > MAX_STEPS) {
    return {
      valid: false,
      reason: `Plan exceeds maximum steps (${MAX_STEPS})`,
    }
  }

  // Check 2: Every action_key must be allowed by scopes
  const invalidActions = proposal.proposedSteps.filter(
    (step) => !allowedActionKeys.has(step.actionKey)
  )

  if (invalidActions.length > 0) {
    return {
      valid: false,
      reason: `Plan contains disallowed actions: ${invalidActions.map((s) => s.actionKey).join(', ')}`,
    }
  }

  // Check 3: If nonDestructiveOnly, filter destructive actions
  const forbiddenActions = [
    'delete',
    'remove',
    'cancel',
    'revoke',
    'payment',
    'transfer',
    'irreversible',
  ]

  const destructiveSteps = proposal.proposedSteps.filter((step) =>
    forbiddenActions.some((forbidden) => step.actionKey.includes(forbidden))
  )

  if (nonDestructiveOnly && destructiveSteps.length > 0) {
    // Filter out destructive steps
    const filteredSteps = proposal.proposedSteps.filter(
      (step) => !destructiveSteps.includes(step)
    )

    if (filteredSteps.length === 0) {
      return {
        valid: false,
        reason: 'All steps filtered out (non-destructive mode)',
      }
    }

    return {
      valid: true,
      filteredSteps: filteredSteps.map((s) => ({
        actionKey: s.actionKey,
        payload: s.payload,
        nonDestructiveOnly: true,
      })),
    }
  }

  // Check 4: Never allow forbidden actions in degraded/unsafe/halted
  // (This is checked by Trust Kernel, but double-check here)
  const alwaysForbidden = ['delete_all', 'wipe', 'format']
  const hasAlwaysForbidden = proposal.proposedSteps.some((step) =>
    alwaysForbidden.some((forbidden) => step.actionKey.includes(forbidden))
  )

  if (hasAlwaysForbidden) {
    return {
      valid: false,
      reason: 'Plan contains forbidden actions',
    }
  }

  // All checks passed
  return {
    valid: true,
    filteredSteps: proposal.proposedSteps.map((s) => ({
      actionKey: s.actionKey,
      payload: s.payload,
      nonDestructiveOnly: s.nonDestructiveOnly,
    })),
  }
}

/**
 * Generate deterministic template hash for audit.
 */
export function generatePlanHash(steps: ExecutionPlanStep[]): string {
  const canonical = steps
    .map((s) => `${s.actionKey}:${JSON.stringify(s.payload)}`)
    .sort()
    .join('|')

  return createHash('sha256').update(canonical).digest('hex').slice(0, 16)
}
