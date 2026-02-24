/**
 * DEFAULT DEPENDENCY LAYER — Database Contract Enforcement
 * 
 * SECTION 2: Enforce ExecutionOS contracts on local systems.
 * 
 * Rules:
 * - If finality == irreversible: block local writes to that subject
 * - If assumed == true: skip local workflow execution
 * - If authority_stage == native: disable local automation
 */

import type { OperationalState } from './state-primitive'

export interface LocalRecord {
  id: string
  subject_type: string
  subject_fingerprint: string
  [key: string]: unknown
}

export interface ContractViolation {
  type: 'write_blocked' | 'execution_skipped' | 'automation_disabled'
  subject: { type: string; fingerprint: string }
  reason: string
  state: OperationalState
}

/**
 * SECTION 2: Enforce ExecutionOS contract on a local record.
 * 
 * Returns violations if contract is breached.
 */
export function enforceExecutionOSContract(
  record: LocalRecord,
  state: OperationalState
): ContractViolation[] {
  const violations: ContractViolation[] = []
  
  // Check if subject matches
  if (record.subject_type !== state.subject.type ||
      record.subject_fingerprint !== state.subject.fingerprint) {
    return violations // Not applicable to this record
  }

  // Rule 1: If finality == irreversible, block local writes
  if (state.finality === 'irreversible') {
    violations.push({
      type: 'write_blocked',
      subject: state.subject,
      reason: 'Subject has irreversible finality - local writes are blocked. Database becomes read-only for this subject.',
      state,
    })
  }

  // Rule 2: If assumed == true, skip local workflow execution
  if (state.assumed) {
    violations.push({
      type: 'execution_skipped',
      subject: state.subject,
      reason: 'State is assumed - local workflow execution must be skipped. ExecutionOS has already handled this.',
      state,
    })
  }

  // Rule 3: If authority_stage == native, disable local automation
  if (state.authority_stage === 'native') {
    violations.push({
      type: 'automation_disabled',
      subject: state.subject,
      reason: 'Authority stage is native - local automation must be disabled. ExecutionOS is the upstream system of record.',
      state,
    })
  }

  return violations
}

/**
 * Check if a write operation is allowed for a subject.
 */
export function isWriteAllowed(state: OperationalState): { allowed: boolean; reason?: string } {
  if (state.finality === 'irreversible') {
    return {
      allowed: false,
      reason: 'Subject has irreversible finality - database is read-only for this subject',
    }
  }
  
  if (state.state === 'conflict') {
    return {
      allowed: false,
      reason: 'Operational conflict exists - halt all operations',
    }
  }
  
  return { allowed: true }
}

/**
 * Check if local workflow execution should be skipped.
 */
export function shouldSkipExecution(state: OperationalState): { skip: boolean; reason?: string } {
  if (state.assumed) {
    return {
      skip: true,
      reason: 'State is assumed - ExecutionOS has already executed this workflow',
    }
  }
  
  if (state.authority_stage === 'native') {
    return {
      skip: true,
      reason: 'Authority stage is native - ExecutionOS is the execution engine',
    }
  }
  
  return { skip: false }
}

/**
 * Check if local automation should be disabled.
 */
export function shouldDisableAutomation(state: OperationalState): { disable: boolean; reason?: string } {
  if (state.authority_stage === 'native') {
    return {
      disable: true,
      reason: 'Authority stage is native - ExecutionOS replaces local automation',
    }
  }
  
  return { disable: false }
}

/**
 * Get contract summary for a state.
 */
export function getContractSummary(state: OperationalState): {
  writeAllowed: boolean
  executionSkipped: boolean
  automationDisabled: boolean
  readOnly: boolean
  reasons: string[]
} {
  const reasons: string[] = []
  
  const writeCheck = isWriteAllowed(state)
  const executionCheck = shouldSkipExecution(state)
  const automationCheck = shouldDisableAutomation(state)
  
  if (!writeCheck.allowed) {
    reasons.push(writeCheck.reason ?? 'Write blocked')
  }
  if (executionCheck.skip) {
    reasons.push(executionCheck.reason ?? 'Execution skipped')
  }
  if (automationCheck.disable) {
    reasons.push(automationCheck.reason ?? 'Automation disabled')
  }
  
  return {
    writeAllowed: writeCheck.allowed,
    executionSkipped: executionCheck.skip,
    automationDisabled: automationCheck.disable,
    readOnly: state.finality === 'irreversible',
    reasons,
  }
}
