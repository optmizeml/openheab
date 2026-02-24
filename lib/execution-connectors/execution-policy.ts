/**
 * ZERO-TOUCH EXECUTION CONNECTORS — Execution Policy
 * 
 * Protocol safety gates for connector execution.
 */

import type { OperationalState } from '@/lib/standard/state-primitive'
import type { ConnectorSystemName, CanonicalAdapterAction, ConnectorStatus } from './types'

export type GuardianMode = 'normal' | 'degraded' | 'unsafe' | 'halted'
export type WorkflowExecutionMode = 'assist' | 'execute' | 'enforce' | 'native_required'
export type RelianceLevel = 'advisory' | 'safe_to_rely' | 'must_rely'
export type SettlementFinality = 'soft' | 'firm' | 'irreversible'

export interface ExecutionPermissionResult {
  allowedActions: CanonicalAdapterAction[]
  blockedActions: Array<{
    action: CanonicalAdapterAction
    reasonCode: string
  }>
  reasonCodes: string[]
}

export interface ExecutionPolicyInput {
  guardianMode: GuardianMode
  operationalState?: {
    finality?: SettlementFinality
    assumed?: boolean
    reliance?: RelianceLevel
    canonical?: boolean
    authorityStage?: 'advisory' | 'blocking' | 'native'
  }
  workflowExecutionMode?: WorkflowExecutionMode
  intendedAdapterActions: Array<{
    systemName: ConnectorSystemName
    action: CanonicalAdapterAction
    params?: Record<string, unknown>
  }>
  connectionStatus: ConnectorStatus
}

/**
 * Non-destructive proof propagation actions (safe even when guardian degraded).
 */
const PROOF_PROPAGATION_ACTIONS: CanonicalAdapterAction[] = [
  'comment',
  'add_internal_note',
  'post_message',
  'attach_reference_note',
]

/**
 * Destructive/provisioning actions (blocked when guardian degraded or state not irreversible).
 */
const DESTRUCTIVE_ACTIONS: CanonicalAdapterAction[] = [
  'close_ticket',
  'transition_issue',
  'update_field',
  'mark_invoice_paid',
  'grant_access',
  'revoke_access',
]

/**
 * Business operation actions (blocked when assumed=true or must_rely).
 */
const BUSINESS_OPERATION_ACTIONS: CanonicalAdapterAction[] = [
  'close_ticket',
  'mark_invoice_paid',
  'grant_access',
  'revoke_access',
]

/**
 * Reference-only actions (safe when assumed/must_rely).
 */
const REFERENCE_ONLY_ACTIONS: CanonicalAdapterAction[] = [
  'comment',
  'add_internal_note',
  'post_message',
  'attach_reference_note',
]

/**
 * Compute execution permission based on protocol safety gates.
 */
export function computeExecutionPermission(
  input: ExecutionPolicyInput
): ExecutionPermissionResult {
  const allowedActions: CanonicalAdapterAction[] = []
  const blockedActions: Array<{ action: CanonicalAdapterAction; reasonCode: string }> = []
  const reasonCodes: string[] = []

  // Gate 1: Connection status
  if (input.connectionStatus !== 'active') {
    reasonCodes.push('connect_required')
    return {
      allowedActions: [],
      blockedActions: input.intendedAdapterActions.map((ia) => ({
        action: ia.action,
        reasonCode: 'connect_required',
      })),
      reasonCodes: ['connect_required'],
    }
  }

  // Gate 2: Guardian mode — unsafe/halted: no execution; degraded: only non-destructive
  if (input.guardianMode === 'unsafe' || input.guardianMode === 'halted') {
    for (const intended of input.intendedAdapterActions) {
      blockedActions.push({
        action: intended.action,
        reasonCode: 'guardian_blocked',
      })
      if (!reasonCodes.includes('guardian_blocked')) {
        reasonCodes.push('guardian_blocked')
      }
    }
  } else if (input.guardianMode === 'degraded') {
    for (const intended of input.intendedAdapterActions) {
      if (PROOF_PROPAGATION_ACTIONS.includes(intended.action)) {
        allowedActions.push(intended.action)
      } else {
        blockedActions.push({
          action: intended.action,
          reasonCode: 'guardian_degraded',
        })
        if (!reasonCodes.includes('guardian_degraded')) {
          reasonCodes.push('guardian_degraded')
        }
      }
    }
  }

  // Gate 3: Finality check (if operational state provided)
  if (input.operationalState) {
    const finality = input.operationalState.finality
    const executionMode = input.workflowExecutionMode || 'execute'
    const authorityStage = input.operationalState.authorityStage || 'advisory'

    if (finality && finality !== 'irreversible') {
      // Only allow assist actions unless enforce mode + native authority
      const isEnforceNative =
        executionMode === 'enforce' && authorityStage === 'native'

      for (const intended of input.intendedAdapterActions) {
        if (PROOF_PROPAGATION_ACTIONS.includes(intended.action)) {
          // Always allow proof propagation
          if (!allowedActions.includes(intended.action)) {
            allowedActions.push(intended.action)
          }
        } else if (DESTRUCTIVE_ACTIONS.includes(intended.action)) {
          if (isEnforceNative) {
            if (!allowedActions.includes(intended.action)) {
              allowedActions.push(intended.action)
            }
          } else {
            if (
              !blockedActions.some((b) => b.action === intended.action && b.reasonCode === 'finality_too_low')
            ) {
              blockedActions.push({
                action: intended.action,
                reasonCode: 'finality_too_low',
              })
              if (!reasonCodes.includes('finality_too_low')) {
                reasonCodes.push('finality_too_low')
              }
            }
          }
        }
      }
    }
  }

  // Gate 4: Assumed/Reliance check
  if (input.operationalState) {
    const assumed = input.operationalState.assumed
    const reliance = input.operationalState.reliance

    if (assumed === true || reliance === 'must_rely') {
      // Block business operations, allow only reference attachment
      for (const intended of input.intendedAdapterActions) {
        if (BUSINESS_OPERATION_ACTIONS.includes(intended.action)) {
          if (
            !blockedActions.some(
              (b) =>
                b.action === intended.action &&
                (b.reasonCode === 'assumed_state' || b.reasonCode === 'must_rely')
            )
          ) {
            blockedActions.push({
              action: intended.action,
              reasonCode: assumed ? 'assumed_state' : 'must_rely',
            })
            const code = assumed ? 'assumed_state' : 'must_rely'
            if (!reasonCodes.includes(code)) {
              reasonCodes.push(code)
            }
          }
        } else if (REFERENCE_ONLY_ACTIONS.includes(intended.action)) {
          // Allow reference-only actions
          if (!allowedActions.includes(intended.action)) {
            allowedActions.push(intended.action)
          }
        }
      }
    }
  }

  // Gate 5: Canonical check (for multi-party workflows)
  if (input.operationalState && input.operationalState.canonical !== true) {
    // Block destructive actions if not canonical
    for (const intended of input.intendedAdapterActions) {
      if (DESTRUCTIVE_ACTIONS.includes(intended.action)) {
        if (
          !blockedActions.some(
            (b) => b.action === intended.action && b.reasonCode === 'non_canonical'
          )
        ) {
          blockedActions.push({
            action: intended.action,
            reasonCode: 'non_canonical',
          })
          if (!reasonCodes.includes('non_canonical')) {
            reasonCodes.push('non_canonical')
          }
        }
      }
    }
  }

  // Final pass: when guardian is normal, allow any intended action not blocked; otherwise use allowed list
  const finalAllowed =
    input.guardianMode === 'normal'
      ? input.intendedAdapterActions
          .map((ia) => ia.action)
          .filter((action) => !blockedActions.some((b) => b.action === action))
      : allowedActions.filter(
          (action) => !blockedActions.some((b) => b.action === action)
        )

  return {
    allowedActions: finalAllowed,
    blockedActions,
    reasonCodes: Array.from(new Set(reasonCodes)),
  }
}
