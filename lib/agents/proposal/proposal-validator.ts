/**
 * TAPL — Proposal Validator
 * 
 * Hard rejection rules. Cannot bypass protocol gates.
 */

import type { ProposedPlan, ProposalContext, ProposalRejectionReasonCode } from './types'
import type { ExecutionPlanStep } from '@/lib/execution/plan/plan-engine'
import { translateReason } from '@/lib/explanation/reason-translator'

const MAX_STEPS = 30

export interface ValidationResult {
  ok: boolean
  rejectionReasonCode?: ProposalRejectionReasonCode
  rejectionReasonStatement?: string
}

/**
 * Validate proposed plan against all protocol gates.
 */
export async function validateProposedPlan(
  plan: ProposedPlan,
  ctx: ProposalContext,
  allowedActionKeys: Set<string>
): Promise<ValidationResult> {
  // Check 1: Contract gates (assumed/must_rely/irreversible)
  if (ctx.operationalState) {
    if (ctx.operationalState.assumed === true) {
      return {
        ok: false,
        rejectionReasonCode: 'violates_contract_gate',
        rejectionReasonStatement: translateReason('skipped_by_contract', 'assumed'),
      }
    }
    if (ctx.operationalState.reliance === 'must_rely') {
      return {
        ok: false,
        rejectionReasonCode: 'violates_contract_gate',
        rejectionReasonStatement: translateReason('skipped_by_contract', 'must_rely'),
      }
    }
    if (ctx.operationalState.finality === 'irreversible') {
      return {
        ok: false,
        rejectionReasonCode: 'violates_contract_gate',
        rejectionReasonStatement: translateReason('skipped_by_contract', 'irreversible'),
      }
    }
  }

  // Check 2: Guardian gates
  if (ctx.guardianMode === 'unsafe' || ctx.guardianMode === 'halted') {
    return {
      ok: false,
      rejectionReasonCode: 'violates_guardian_gate',
      rejectionReasonStatement: translateReason('blocked_guardian', ctx.guardianMode === 'halted' ? 'guardian_halted' : 'guardian_unsafe'),
    }
  }

  // Check 3: Step limit
  if (plan.steps.length > MAX_STEPS) {
    return {
      ok: false,
      rejectionReasonCode: 'exceeds_step_limit',
      rejectionReasonStatement: `Plan exceeds maximum steps (${MAX_STEPS}).`,
    }
  }

  // Check 4: Scope gates
  if (!ctx.scopeAllowedPlanes.includes(plan.plane)) {
    return {
      ok: false,
      rejectionReasonCode: 'violates_scope',
      rejectionReasonStatement: translateReason('blocked_by_scope', 'missing_scope_binding'),
    }
  }

  // Check 5: Action keys must be allowed
  const disallowedActions = plan.steps.filter((step) => !allowedActionKeys.has(step.actionKey))
  if (disallowedActions.length > 0) {
    return {
      ok: false,
      rejectionReasonCode: 'contains_disallowed_action',
      rejectionReasonStatement: `Plan contains disallowed actions: ${disallowedActions.map((s) => s.actionKey).join(', ')}`,
    }
  }

  // Check 6: Safe mode gates
  try {
    const { isSafeModeEnabled, isActionAllowedInSafeMode } = await import('@/lib/execution/safe-mode')
    if (isSafeModeEnabled()) {
      const hasDisallowedAction = plan.steps.some((step) => !isActionAllowedInSafeMode(step.actionKey))
      if (hasDisallowedAction) {
        return {
          ok: false,
          rejectionReasonCode: 'violates_safe_mode',
          rejectionReasonStatement: translateReason('blocked_safe_mode', 'safe_mode_blocked'),
        }
      }
    }
  } catch {
    // Safe mode check failed, continue (best-effort)
  }

  // Check 7: SLO gates (error budget exhausted) - safe fallback always allowed
  if (!plan.rationaleCodes.includes('safe_fallback')) {
    try {
      const { isExecutionWithinSLO } = await import('@/lib/execution/slo')
      if (!(await isExecutionWithinSLO(ctx.orgId))) {
        return {
          ok: false,
          rejectionReasonCode: 'violates_budget', // SLO is a form of budget
          rejectionReasonStatement: translateReason('blocked_slo_exceeded'),
        }
      }
    } catch {
      // SLO check failed, continue (best-effort)
    }
  }

  // Check 8: Budget gates (if near limit and plan is not safe fallback)
  if (
    ctx.budgetsSummary &&
    ctx.budgetsSummary.percentUsed >= 0.8 &&
    !plan.rationaleCodes.includes('safe_fallback')
  ) {
    return {
      ok: false,
      rejectionReasonCode: 'violates_budget',
      rejectionReasonStatement: translateReason('blocked_budget', 'budget_exceeded'),
    }
  }

  // Check 9: Provider health (circuit breaker)
  if (plan.plane === 'connectors' && ctx.providerHealth) {
    const unhealthyProvider = ctx.providerHealth.find(
      (p) => p.circuitBreakerOpen || p.needsReauth
    )
    if (unhealthyProvider) {
      return {
        ok: false,
        rejectionReasonCode: 'provider_unhealthy',
        rejectionReasonStatement: translateReason('blocked_circuit_open'),
      }
    }
  }

  // Check 10: Tab context mismatch
  if (
    plan.plane === 'sidecar' &&
    ctx.tabContextHash &&
    ctx.expectedTabContextHash &&
    ctx.tabContextHash !== ctx.expectedTabContextHash
  ) {
    return {
      ok: false,
      rejectionReasonCode: 'tab_context_mismatch',
      rejectionReasonStatement: translateReason('manual_login_required', 'tab_context_mismatch'),
    }
  }

  // Check 11: Degraded mode — only non-destructive allowed
  if (ctx.guardianMode === 'degraded') {
    const nonDestructiveActions = ['comment', 'note', 'message', 'attach_reference', 'repair_drift']
    const hasDestructive = plan.steps.some(
      (step) => !nonDestructiveActions.includes(step.actionKey)
    )
    if (hasDestructive) {
      return {
        ok: false,
        rejectionReasonCode: 'violates_guardian_gate',
        rejectionReasonStatement: translateReason('allowed_non_destructive'),
      }
    }
  }

  // All checks passed
  return { ok: true }
}
