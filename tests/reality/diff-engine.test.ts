/**
 * Reality diff engine: aligned, drift, conflict, pending
 */

import { describe, it, expect } from 'vitest'
import {
  diffObservedVsOperational,
  type ObservedStateInput,
  type OperationalState,
} from '@/lib/reality/diff-engine'

function opState(overrides: Partial<OperationalState> = {}): OperationalState {
  return {
    subject: { type: 'portal', fingerprint: 'fp1' },
    state: 'active',
    finality: 'soft',
    assumed: false,
    reliance: 'advisory',
    authority_stage: 'advisory',
    effective_at: new Date().toISOString(),
    proof: {},
    canonical: false,
    truth_source: 'synthetic',
    ...overrides,
  }
}

describe('diffObservedVsOperational', () => {
  it('aligned when state matches', () => {
    const observed: ObservedStateInput = {
      subjectType: 'portal',
      subjectFingerprint: 'fp1',
      state: 'active',
    }
    const result = diffObservedVsOperational(observed, opState({ state: 'active' }))
    expect(result.status).toBe('aligned')
    expect(result.repairAllowed).toBe(false)
    expect(result.recommendedRepairPlane).toBeNull()
  })

  it('drift when state differs and not canonical', () => {
    const observed: ObservedStateInput = {
      subjectType: 'portal',
      subjectFingerprint: 'fp1',
      state: 'inactive',
    }
    const result = diffObservedVsOperational(observed, opState({ state: 'active', canonical: false }))
    expect(result.status).toBe('drift')
    expect(result.repairAllowed).toBe(true)
    expect(result.recommendedRepairPlane).toBe('cloud')
  })

  it('conflict when canonical and state differs', () => {
    const observed: ObservedStateInput = {
      subjectType: 'portal',
      subjectFingerprint: 'fp1',
      state: 'inactive',
    }
    const result = diffObservedVsOperational(observed, opState({ state: 'active', canonical: true }))
    expect(result.status).toBe('conflict')
    expect(result.repairAllowed).toBe(false)
    expect(result.recommendedRepairPlane).toBeNull()
  })

  it('pending when no operational state', () => {
    const observed: ObservedStateInput = {
      subjectType: 'portal',
      subjectFingerprint: 'fp1',
      state: 'active',
    }
    const result = diffObservedVsOperational(observed, null)
    expect(result.status).toBe('pending')
    expect(result.repairAllowed).toBe(true)
    expect(result.recommendedRepairPlane).toBe('cloud')
  })

  it('irreversible assumed must_rely => aligned', () => {
    const observed: ObservedStateInput = {
      subjectType: 'portal',
      subjectFingerprint: 'fp1',
      state: 'other',
    }
    const result = diffObservedVsOperational(
      observed,
      opState({
        state: 'active',
        finality: 'irreversible',
        assumed: true,
        reliance: 'must_rely',
      })
    )
    expect(result.status).toBe('aligned')
    expect(result.repairAllowed).toBe(false)
  })

  it('subject mismatch => conflict', () => {
    const observed: ObservedStateInput = {
      subjectType: 'portal',
      subjectFingerprint: 'fp2',
      state: 'active',
    }
    const result = diffObservedVsOperational(observed, opState())
    expect(result.status).toBe('conflict')
    expect(result.repairAllowed).toBe(false)
  })
})
