/**
 * DEFAULT DEPENDENCY LAYER — Local Mirror Adapter
 * 
 * SECTION 1: Pure function to apply OperationalState to local state.
 * 
 * This adapter replaces:
 * - reconciliation jobs
 * - polling loops
 * - workflow engines
 * - retry logic
 * - dispute handling
 * - eventual consistency handlers
 * 
 * Usage:
 *   onStateChange(state) {
 *     applyStateLocally(state)
 *   }
 * 
 * No HTTP calls. No decision logic. No retries.
 */

import type { OperationalState } from './state-primitive'

export interface LocalState {
  [key: string]: unknown
}

export interface ApplyResult {
  newLocalState: LocalState
  mutations: Array<{
    field: string
    oldValue: unknown
    newValue: unknown
    reason: string
  }>
  applied: boolean
  skipped: boolean
  reason?: string
}

/**
 * SECTION 1: Apply OperationalState to local state deterministically.
 * 
 * This function is:
 * - Idempotent: Same state applied multiple times = same result
 * - Replay-safe: Can replay from any timestamp
 * - Deterministic: Same input = same output
 * 
 * Responsibilities:
 * - ticket_closed → close ticket
 * - invoice_paid → mark paid
 * - access_revoked → remove permissions
 * - subscription_cancelled → terminate plan
 */
export function applyOperationalState(
  previousLocalState: LocalState,
  operationalState: OperationalState
): ApplyResult {
  const mutations: ApplyResult['mutations'] = []
  const newLocalState = { ...previousLocalState }
  let applied = false
  let skipped = false
  let reason: string | undefined

  // Extract subject identifier
  const subjectKey = `${operationalState.subject.type}:${operationalState.subject.fingerprint}`
  
  // Check if we've already applied this state (idempotency)
  const lastAppliedState = previousLocalState[`${subjectKey}:last_applied_state`] as string | undefined
  const lastAppliedTimestamp = previousLocalState[`${subjectKey}:last_applied_timestamp`] as string | undefined
  
  if (lastAppliedState === operationalState.state && 
      lastAppliedTimestamp === operationalState.effective_at) {
    skipped = true
    reason = 'State already applied (idempotent)'
    return { newLocalState, mutations, applied, skipped, reason }
  }

  // Apply state based on subject type and state value
  const stateValue = operationalState.state
  const subjectType = operationalState.subject.type

  // Core state mutations
  newLocalState[subjectKey] = {
    state: stateValue,
    finality: operationalState.finality,
    assumed: operationalState.assumed,
    reliance: operationalState.reliance,
    authority_stage: operationalState.authority_stage,
    canonical: operationalState.canonical,
    effective_at: operationalState.effective_at,
    proof: operationalState.proof,
  }

  mutations.push({
    field: subjectKey,
    oldValue: previousLocalState[subjectKey],
    newValue: newLocalState[subjectKey],
    reason: `Applied OperationalState: ${stateValue}`,
  })

  // Subject-type-specific mutations
  switch (subjectType) {
    case 'invoice':
      if (stateValue === 'paid' || stateValue === 'valid') {
        newLocalState[`${subjectKey}:status`] = 'paid'
        newLocalState[`${subjectKey}:paid_at`] = operationalState.effective_at
        mutations.push({
          field: `${subjectKey}:status`,
          oldValue: previousLocalState[`${subjectKey}:status`],
          newValue: 'paid',
          reason: 'Invoice paid',
        })
      } else if (stateValue === 'invalid' || stateValue === 'revoked') {
        newLocalState[`${subjectKey}:status`] = 'invalid'
        mutations.push({
          field: `${subjectKey}:status`,
          oldValue: previousLocalState[`${subjectKey}:status`],
          newValue: 'invalid',
          reason: 'Invoice invalidated',
        })
      }
      break

    case 'subscription':
      if (stateValue === 'cancelled' || stateValue === 'terminated') {
        newLocalState[`${subjectKey}:status`] = 'cancelled'
        newLocalState[`${subjectKey}:cancelled_at`] = operationalState.effective_at
        mutations.push({
          field: `${subjectKey}:status`,
          oldValue: previousLocalState[`${subjectKey}:status`],
          newValue: 'cancelled',
          reason: 'Subscription cancelled',
        })
      } else if (stateValue === 'active' || stateValue === 'valid') {
        newLocalState[`${subjectKey}:status`] = 'active'
        mutations.push({
          field: `${subjectKey}:status`,
          oldValue: previousLocalState[`${subjectKey}:status`],
          newValue: 'active',
          reason: 'Subscription active',
        })
      }
      break

    case 'service_access':
      if (stateValue === 'revoked' || stateValue === 'access_revoked') {
        newLocalState[`${subjectKey}:permissions`] = []
        newLocalState[`${subjectKey}:revoked_at`] = operationalState.effective_at
        mutations.push({
          field: `${subjectKey}:permissions`,
          oldValue: previousLocalState[`${subjectKey}:permissions`],
          newValue: [],
          reason: 'Access revoked',
        })
      } else if (stateValue === 'granted' || stateValue === 'valid') {
        // Keep existing permissions or set default
        if (!newLocalState[`${subjectKey}:permissions`]) {
          newLocalState[`${subjectKey}:permissions`] = ['read']
        }
        mutations.push({
          field: `${subjectKey}:permissions`,
          oldValue: previousLocalState[`${subjectKey}:permissions`],
          newValue: newLocalState[`${subjectKey}:permissions`],
          reason: 'Access granted',
        })
      }
      break

    case 'account_status':
      if (stateValue === 'closed' || stateValue === 'suspended') {
        newLocalState[`${subjectKey}:status`] = stateValue
        newLocalState[`${subjectKey}:closed_at`] = operationalState.effective_at
        mutations.push({
          field: `${subjectKey}:status`,
          oldValue: previousLocalState[`${subjectKey}:status`],
          newValue: stateValue,
          reason: `Account ${stateValue}`,
        })
      }
      break

    case 'contract':
      if (stateValue === 'terminated' || stateValue === 'expired') {
        newLocalState[`${subjectKey}:status`] = stateValue
        newLocalState[`${subjectKey}:terminated_at`] = operationalState.effective_at
        mutations.push({
          field: `${subjectKey}:status`,
          oldValue: previousLocalState[`${subjectKey}:status`],
          newValue: stateValue,
          reason: `Contract ${stateValue}`,
        })
      }
      break
  }

  // Handle conflicts
  if (stateValue === 'conflict') {
    newLocalState[`${subjectKey}:conflict`] = true
    newLocalState[`${subjectKey}:conflict_detected_at`] = operationalState.effective_at
    mutations.push({
      field: `${subjectKey}:conflict`,
      oldValue: previousLocalState[`${subjectKey}:conflict`],
      newValue: true,
      reason: 'Operational conflict detected - halt local operations',
    })
  }

  // Track finality for contract enforcement
  if (operationalState.finality === 'irreversible') {
    newLocalState[`${subjectKey}:irreversible`] = true
    newLocalState[`${subjectKey}:irreversible_at`] = operationalState.effective_at
    mutations.push({
      field: `${subjectKey}:irreversible`,
      oldValue: previousLocalState[`${subjectKey}:irreversible`],
      newValue: true,
      reason: 'State is irreversible - local writes blocked',
    })
  }

  // Track applied state for idempotency
  newLocalState[`${subjectKey}:last_applied_state`] = operationalState.state
  newLocalState[`${subjectKey}:last_applied_timestamp`] = operationalState.effective_at
  newLocalState[`${subjectKey}:last_applied_finality`] = operationalState.finality

  applied = true
  return { newLocalState, mutations, applied, skipped, reason }
}

/**
 * Replay states from a list (for database rebuild).
 */
export function replayStates(
  initialState: LocalState,
  states: OperationalState[]
): LocalState {
  let currentState = initialState
  
  for (const state of states) {
    const result = applyOperationalState(currentState, state)
    currentState = result.newLocalState
  }
  
  return currentState
}

/**
 * Check if state can be applied (contract enforcement).
 */
export function canApplyState(
  localState: LocalState,
  operationalState: OperationalState
): { allowed: boolean; reason?: string } {
  const subjectKey = `${operationalState.subject.type}:${operationalState.subject.fingerprint}`
  
  // Check if already irreversible (read-only)
  if (localState[`${subjectKey}:irreversible`]) {
    return {
      allowed: false,
      reason: 'Subject is irreversible - local writes blocked',
    }
  }
  
  // Check if conflict exists
  if (localState[`${subjectKey}:conflict`]) {
    return {
      allowed: false,
      reason: 'Operational conflict exists - halt operations',
    }
  }
  
  return { allowed: true }
}
