/**
 * REALITY — Diff engine: observed vs operational state
 * Output: status (aligned | drift | conflict | pending), repairAllowed, recommendedRepairPlane
 */

import type { OperationalState } from '@/lib/standard/state-primitive'

export type DiffStatus = 'aligned' | 'drift' | 'conflict' | 'pending'
export type RepairPlane = 'cloud' | 'browser' | 'desktop'

export interface ObservedStateInput {
  subjectType: string
  subjectFingerprint: string
  state: string
  proofHash?: string
  executionEventId?: string
}

export interface DiffResult {
  status: DiffStatus
  repairAllowed: boolean
  recommendedRepairPlane: RepairPlane | null
  reason?: string
}

/**
 * Compare observed state (from sidecar/runtime-node/connector) with OperationalState.
 * Rules:
 * - If canonical conflict => conflict
 * - If irreversible assumed must_rely => aligned unless evidence contradicts
 * - If mismatch and repairAllowed => recommend plane
 */
export function diffObservedVsOperational(
  observed: ObservedStateInput,
  operational: OperationalState | null
): DiffResult {
  if (!operational) {
    return {
      status: 'pending',
      repairAllowed: true,
      recommendedRepairPlane: 'cloud',
      reason: 'no_operational_state',
    }
  }

  const subMatch =
    operational.subject.type === observed.subjectType &&
    operational.subject.fingerprint === observed.subjectFingerprint
  if (!subMatch) {
    return {
      status: 'conflict',
      repairAllowed: false,
      recommendedRepairPlane: null,
      reason: 'subject_mismatch',
    }
  }

  if (operational.finality === 'irreversible') {
    if (operational.assumed && operational.reliance === 'must_rely') {
      return {
        status: 'aligned',
        repairAllowed: false,
        recommendedRepairPlane: null,
        reason: 'irreversible_assumed_must_rely',
      }
    }
    return {
      status: 'aligned',
      repairAllowed: false,
      recommendedRepairPlane: null,
      reason: 'irreversible_read_only',
    }
  }

  const stateMatch = operational.state === observed.state
  if (stateMatch) {
    return {
      status: 'aligned',
      repairAllowed: false,
      recommendedRepairPlane: null,
    }
  }

  if (operational.canonical && observed.state !== operational.state) {
    return {
      status: 'conflict',
      repairAllowed: false,
      recommendedRepairPlane: null,
      reason: 'canonical_conflict',
    }
  }

  return {
    status: 'drift',
    repairAllowed: true,
    recommendedRepairPlane: 'cloud',
    reason: 'state_mismatch',
  }
}
