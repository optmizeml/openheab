/**
 * ExecutionOS v2 — Causal chain hash (deterministic).
 */

import { describe, it, expect } from 'vitest'
import { computeCausalChainHash } from '@/lib/policy/outcome-policy'

describe('clearing/causal-hash', () => {
  it('same link IDs produce same hash', () => {
    const ids1 = [1, 2, 3]
    const ids2 = [1, 2, 3]
    const h1 = computeCausalChainHash(ids1)
    const h2 = computeCausalChainHash(ids2)
    expect(h1).toBe(h2)
  })

  it('sorted order matters (deterministic)', () => {
    const ids1 = [3, 1, 2]
    const ids2 = [1, 2, 3]
    const h1 = computeCausalChainHash(ids1)
    const h2 = computeCausalChainHash(ids2)
    expect(h1).toBe(h2)
  })

  it('different link IDs produce different hash', () => {
    const h1 = computeCausalChainHash([1, 2])
    const h2 = computeCausalChainHash([1, 3])
    expect(h1).not.toBe(h2)
  })

  it('empty array returns empty hash', () => {
    const h = computeCausalChainHash([])
    expect(h).toBeDefined()
    expect(h.length).toBeGreaterThan(0)
  })

  it('hash is sha256 hex string', () => {
    const h = computeCausalChainHash([1, 2, 3])
    expect(h).toMatch(/^[a-f0-9]{64}$/)
  })
})
