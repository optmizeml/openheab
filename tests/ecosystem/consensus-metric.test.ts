/**
 * ExecutionOS v2.4 — Policy consensus level. Deterministic.
 */

import { describe, it, expect } from 'vitest'
import { computeConsensusLevel, type ConsensusLevel } from '@/lib/clearing/consensus-level'

describe('consensus-metric', () => {
  it('isolated when coordination isolated and few integrators', () => {
    expect(computeConsensusLevel('isolated', 0, 0)).toBe('isolated')
    expect(computeConsensusLevel('isolated', 1, 0)).toBe('isolated')
  })

  it('multi-party when multiple integrators or non-isolated', () => {
    expect(computeConsensusLevel('isolated', 2, 0)).toBe('multi-party')
    expect(computeConsensusLevel('shared', 0, 0)).toBe('multi-party')
  })

  it('converged when confirmations >= 3 or integrators >= 3', () => {
    expect(computeConsensusLevel('shared', 2, 3)).toBe('converged')
    expect(computeConsensusLevel('shared', 3, 0)).toBe('converged')
  })

  it('widely_confirmed when confirmations >= 10 and integrators >= 2', () => {
    expect(computeConsensusLevel('shared', 2, 10)).toBe('widely_confirmed')
  })

  it('levels are valid ConsensusLevel', () => {
    const levels: ConsensusLevel[] = ['isolated', 'multi-party', 'converged', 'widely_confirmed']
    levels.forEach((l) => {
      expect(computeConsensusLevel('shared', 5, 5)).toMatch(/^(isolated|multi-party|converged|widely_confirmed)$/)
    })
  })
})
