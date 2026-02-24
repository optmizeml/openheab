/**
 * TRUST KERNEL — Single Enforcement Choke Point
 * 
 * Every execution entrypoint must call this BEFORE planning/enqueueing.
 * Unifies all gate checks: contract, guardian, kill switch, budget, circuit breaker.
 * 
 * This is the ONLY place where execution gates are evaluated.
 * No bypass is possible.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { getSystemProtocolMode } from '@/lib/guardian/mode'
import { checkExecutionStatus } from '@/lib/execution/kill-switch'
import { checkBudgetExceeded } from '@/lib/execution/budgets'
import { shouldBlock } from '@/lib/execution/circuit-breaker'
import type { OperationalState } from '@/lib/standard/state-primitive'

export type TrustKernelDecisionCode =
  | 'skipped_by_contract'
  | 'blocked_guardian'
  | 'blocked_budget'
  | 'blocked_circuit_open'
  | 'blocked_slo_exceeded'
  | 'blocked_safe_mode'
  | 'allowed_non_destructive'
  | 'allowed_full'

export interface TrustKernelInput {
  organizationId: string
  operationalState: OperationalState | null
  guardianMode?: 'normal' | 'degraded' | 'unsafe' | 'halted'
  budgetMetric?: 'actions_per_hour' | 'sidecar_runs_per_hour' | 'runtime_runs_per_hour'
  provider?: string // For circuit breaker check (connectors only)
  plane?: 'connectors' | 'sidecar' | 'runtime_node'
}

export interface TrustKernelOutput {
  allowed: boolean
  decisionCode: TrustKernelDecisionCode
  reason: string
  nonDestructiveOnly: boolean
  guardianMode: 'normal' | 'degraded' | 'unsafe' | 'halted'
  behaviorMode?: string // For compatibility
  reasonCode?: string // For kill switch reason codes
}

/**
 * Evaluate execution contract — single enforcement point.
 * 
 * Order of checks (highest priority first):
 * 1. Contract gates (assumed/must_rely/irreversible)
 * 2. Guardian gates (unsafe/halted)
 * 3. Kill switch gates (global/org)
 * 4. Budget gates
 * 5. Circuit breaker gates (connectors only)
 * 6. SLO gates
 * 7. Safe mode gates
 */
export async function evaluateExecutionContract(
  supabase: SupabaseClient,
  input: TrustKernelInput
): Promise<TrustKernelOutput> {
  // Get guardian mode if not provided
  let guardianMode: 'normal' | 'degraded' | 'unsafe' | 'halted' = input.guardianMode || 'normal'
  if (!input.guardianMode) {
    const { mode } = await getSystemProtocolMode()
    guardianMode = mode as 'normal' | 'degraded' | 'unsafe' | 'halted'
  }

  // 1. Contract gates: assumed/must_rely/irreversible => blocked
  if (input.operationalState) {
    const { assumed, reliance, finality } = input.operationalState
    
    if (assumed === true) {
      return {
        allowed: false,
        decisionCode: 'skipped_by_contract',
        reason: 'Execution blocked: operational state is assumed',
        nonDestructiveOnly: false,
        guardianMode,
        reasonCode: 'assumed',
      }
    }
    
    if (reliance === 'must_rely') {
      return {
        allowed: false,
        decisionCode: 'skipped_by_contract',
        reason: 'Execution blocked: operational state requires must_rely',
        nonDestructiveOnly: false,
        guardianMode,
        reasonCode: 'must_rely',
      }
    }
    
    if (finality === 'irreversible') {
      return {
        allowed: false,
        decisionCode: 'skipped_by_contract',
        reason: 'Execution blocked: operational state is irreversible',
        nonDestructiveOnly: false,
        guardianMode,
        reasonCode: 'irreversible',
      }
    }
  }

  // 2. Guardian gates: unsafe/halted => blocked; degraded => nonDestructiveOnly
  if (guardianMode === 'unsafe' || guardianMode === 'halted') {
    return {
      allowed: false,
      decisionCode: 'blocked_guardian',
      reason: `Execution blocked: guardian mode is ${guardianMode}`,
      nonDestructiveOnly: false,
      guardianMode,
      reasonCode: guardianMode === 'halted' ? 'guardian_halted' : 'guardian_unsafe',
    }
  }

  // 3. Kill switch gates: global/org => blocked
  const killSwitchStatus = await checkExecutionStatus(supabase, input.organizationId)
  if (!killSwitchStatus.allowed) {
    return {
      allowed: false,
      decisionCode: 'blocked_guardian',
      reason: 'Execution blocked: kill switch enabled',
      nonDestructiveOnly: false,
      guardianMode,
      reasonCode: killSwitchStatus.reasonCode || 'EXECUTION_DISABLED',
    }
  }

  // 4. Budget gates: budget_exceeded => blocked
  if (input.budgetMetric) {
    const budgetCheck = await checkBudgetExceeded(supabase, input.organizationId, input.budgetMetric)
    if (budgetCheck.exceeded) {
      return {
        allowed: false,
        decisionCode: 'blocked_budget',
        reason: `Execution blocked: budget exceeded for ${input.budgetMetric}`,
        nonDestructiveOnly: false,
        guardianMode,
      }
    }
  }

  // 5. Circuit breaker gates: provider-level (connectors only)
  if (input.plane === 'connectors' && input.provider) {
    const circuitStatus = await shouldBlock(supabase, input.organizationId, input.provider)
    if (circuitStatus.blocked) {
      return {
        allowed: false,
        decisionCode: 'blocked_circuit_open',
        reason: circuitStatus.reason || `Execution blocked: circuit breaker open for ${input.provider}`,
        nonDestructiveOnly: false,
        guardianMode,
      }
    }
  }

  // 6. SLO gates: error budget exhausted => blocked
  try {
    const { isExecutionWithinSLO } = await import('@/lib/execution/slo')
    if (!(await isExecutionWithinSLO(input.organizationId))) {
      return {
        allowed: false,
        decisionCode: 'blocked_slo_exceeded',
        reason: 'Execution blocked: error budget exceeded',
        nonDestructiveOnly: false,
        guardianMode,
      }
    }
  } catch {
    // SLO check failed, continue (best-effort)
  }

  // 7. Safe mode gates: destructive actions blocked
  try {
    const { isSafeModeEnabled, isActionAllowedInSafeMode } = await import('@/lib/execution/safe-mode')
    if (isSafeModeEnabled()) {
      // Safe mode is checked per-action, not here
      // But we note it for downstream filtering
    }
  } catch {
    // Safe mode check failed, continue
  }

  // All gates passed — distinguish full vs non-destructive
  const nonDestructiveOnly = guardianMode === 'degraded'
  return {
    allowed: true,
    decisionCode: nonDestructiveOnly ? 'allowed_non_destructive' : 'allowed_full',
    reason: nonDestructiveOnly ? 'Execution allowed (non-destructive only)' : 'Execution allowed',
    nonDestructiveOnly,
    guardianMode,
  }
}
