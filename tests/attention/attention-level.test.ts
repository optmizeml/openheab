/**
 * Attention level computation: deterministic transitions based on metrics.
 */

import { describe, it, expect } from 'vitest'
import { determineAttentionLevel, type AttentionMetrics } from '@/lib/attention/attention-level'

describe('attention-level', () => {
  it('observe is default', () => {
    const metrics: AttentionMetrics = {
      compatibilityMode: 'observe',
      conflictRate: 0.1,
      temporalStability: 0.5,
      referenceConfirmations: 0,
    }
    expect(determineAttentionLevel(metrics)).toBe('observe')
  })

  it('assist: compatibility assist OR temporal > 0.9', () => {
    expect(determineAttentionLevel({
      compatibilityMode: 'assist',
      conflictRate: 0.1,
      temporalStability: 0.5,
      referenceConfirmations: 0,
    })).toBe('assist')

    expect(determineAttentionLevel({
      compatibilityMode: 'observe',
      conflictRate: 0.1,
      temporalStability: 0.95,
      referenceConfirmations: 0,
    })).toBe('assist')
  })

  it('rely: compatibility rely OR (temporal > 0.95 AND conflict < 0.02)', () => {
    expect(determineAttentionLevel({
      compatibilityMode: 'rely',
      conflictRate: 0.1,
      temporalStability: 0.5,
      referenceConfirmations: 0,
    })).toBe('rely')

    expect(determineAttentionLevel({
      compatibilityMode: 'assist',
      conflictRate: 0.01,
      temporalStability: 0.96,
      referenceConfirmations: 0,
    })).toBe('rely')
  })

  it('delegate: compatibility delegate AND >= 20 confirmations', () => {
    expect(determineAttentionLevel({
      compatibilityMode: 'delegate',
      conflictRate: 0.01,
      temporalStability: 0.98,
      referenceConfirmations: 20,
    })).toBe('delegate')

    expect(determineAttentionLevel({
      compatibilityMode: 'delegate',
      conflictRate: 0.01,
      temporalStability: 0.98,
      referenceConfirmations: 10,
    })).toBe('rely') // Falls back to rely without enough confirmations
  })

  it('priority order: delegate > rely > assist > observe', () => {
    // delegate with confirmations
    expect(determineAttentionLevel({
      compatibilityMode: 'delegate',
      conflictRate: 0.01,
      temporalStability: 0.98,
      referenceConfirmations: 25,
    })).toBe('delegate')

    // rely conditions but delegate mode without confirmations -> rely
    expect(determineAttentionLevel({
      compatibilityMode: 'delegate',
      conflictRate: 0.01,
      temporalStability: 0.98,
      referenceConfirmations: 5,
    })).toBe('rely')
  })
})
