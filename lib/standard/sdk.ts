/**
 * DEFAULT DEPENDENCY LAYER — Simplified SDK
 * 
 * SDK provides:
 * - State subscription (1 line)
 * - State application (1 function)
 * - Contract enforcement
 * - Failure ownership
 * - Migration assistance
 * 
 * No workflow APIs. No decision APIs. No action APIs.
 * External systems delete workflow engines.
 */

import type { ConvergencePolicy } from '@/lib/convergence/types'
import type { OperationalState } from './state-primitive'

// Re-export all default dependency layer functions
export {
  applyOperationalState,
  replayStates as replayStatesLocal,
  canApplyState,
} from './local-mirror-adapter'

export {
  enforceExecutionOSContract,
  isWriteAllowed,
  shouldSkipExecution,
  shouldDisableAutomation,
  getContractSummary,
} from './contract-enforcement'

export {
  analyzeWorkflowForDeletion,
  generateDeletionReport,
} from './deletion-advisor'

export {
  checkPassiveModeRecommendation,
  trackStateMirrored,
} from './passive-mode-autoconfig'

export {
  detectDivergence,
  checkAndCorrectDivergence,
  batchCheckDivergence,
} from './failure-ownership'

export interface StateSubscriptionOptions {
  organizationId: string
  externalSystem: string
  subjectTypes?: string[]
  finalityLevels?: string[]
  onStateChange: (state: OperationalState) => void
  onError?: (error: Error) => void
}

/**
 * SECTION 5: Subscribe to state changes.
 * External systems implement: onStateChange(state) { applyStateLocally(state) }
 */
export async function subscribeStates(options: StateSubscriptionOptions): Promise<() => void> {
  const { organizationId, externalSystem, subjectTypes, finalityLevels, onStateChange, onError } = options
  
  const params = new URLSearchParams({
    organization_id: organizationId,
    external_system: externalSystem,
  })
  if (subjectTypes && subjectTypes.length > 0) {
    params.append('subject_types', subjectTypes.join(','))
  }
  if (finalityLevels && finalityLevels.length > 0) {
    params.append('finality_levels', finalityLevels.join(','))
  }
  
  const url = `/api/state/subscribe?${params.toString()}`
  const eventSource = new EventSource(url)
  
  eventSource.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data)
      if (data.type === 'state_change' && data.state) {
        onStateChange(data.state)
      }
    } catch (error) {
      onError?.(error as Error)
    }
  }
  
  eventSource.onerror = (error) => {
    onError?.(error as any)
  }
  
  // Return unsubscribe function
  return () => {
    eventSource.close()
  }
}

/**
 * ECL SECTION 5: Get convergence policy for system/workflow.
 */
export async function getConvergencePolicy(params: {
  organizationId: string
  externalSystem: string
  workflowName: string
}): Promise<ConvergencePolicy> {
  const response = await fetch(
    `/api/convergence/policy?organization_id=${params.organizationId}&external_system=${params.externalSystem}&workflow_name=${params.workflowName}`
  )
  return response.json()
}

/**
 * ECL SECTION 5: Check if system should become passive.
 */
export function shouldBecomePassive(policy: ConvergencePolicy): boolean {
  return policy.systemModeTarget === 'passive'
}

/**
 * ECL SECTION 5: Check if workflow logic should be deleted.
 */
export function shouldDeleteWorkflowLogic(policy: ConvergencePolicy): boolean {
  return policy.authorityStage === 'native' || policy.executionMode === 'native_required'
}

/**
 * ECL SECTION 5: Get required headers for policy.
 */
export function requiredHeaders(policy: ConvergencePolicy): Record<string, string> {
  const headers: Record<string, string> = {
    'X-ExecutionOS-Integration-Collapse': shouldDeleteWorkflowLogic(policy) ? 'true' : 'false',
    'X-ExecutionOS-System-Mode': policy.systemModeTarget,
    'X-ExecutionOS-Authority-Stage': policy.authorityStage,
  }
  return headers
}

/**
 * SECTION 5: Get current state for subject.
 */
export async function getCurrentState(params: {
  organizationId: string
  subjectType: string
  subjectFingerprint: string
}): Promise<OperationalState | null> {
  const response = await fetch(
    `/api/state/${params.subjectType}/${params.subjectFingerprint}?organization_id=${params.organizationId}`
  )
  
  if (!response.ok) {
    if (response.status === 404) return null
    throw new Error(`Failed to get state: ${response.statusText}`)
  }
  
  return await response.json()
}

/**
 * SECTION 5: Link local record to execution event.
 */
export async function linkLocalRecord(params: {
  executionEventId: string
  organizationId: string
  externalSystem: string
  localRecordId: string
  recordType: string
}): Promise<void> {
  const response = await fetch('/api/link/record', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      execution_event_id: params.executionEventId,
      organization_id: params.organizationId,
      external_system: params.externalSystem,
      local_record_id: params.localRecordId,
      record_type: params.recordType,
    }),
  })
  
  if (!response.ok) {
    throw new Error(`Failed to link record: ${response.statusText}`)
  }
}

/**
 * SECTION 4: Replay states from timestamp (for database rebuild).
 */
export async function replayStates(params: {
  organizationId: string
  fromTimestamp: Date
  subjectType?: string
  subjectFingerprint?: string
}): Promise<OperationalState[]> {
  const searchParams = new URLSearchParams({
    organization_id: params.organizationId,
    from: params.fromTimestamp.toISOString(),
  })
  if (params.subjectType) {
    searchParams.append('subject_type', params.subjectType)
  }
  if (params.subjectFingerprint) {
    searchParams.append('subject_fingerprint', params.subjectFingerprint)
  }
  
  const response = await fetch(`/api/state/replay?${searchParams.toString()}`)
  
  if (!response.ok) {
    throw new Error(`Failed to replay states: ${response.statusText}`)
  }
  
  const data = await response.json()
  return data.states ?? []
}
