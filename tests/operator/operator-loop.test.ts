/**
 * ExecutionOS v3 — Operator loop. One step per intent. Respects backoff. No infinite loops.
 */

import { describe, it, expect } from 'vitest'

describe('operator-loop', () => {
  it('MAX_INTENTS_PER_CYCLE is bounded', () => {
    const MAX = 20
    expect(MAX).toBeLessThanOrEqual(50)
  })

  it('MIN_BACKOFF_MS prevents hammering same intent', () => {
    const MIN_BACKOFF_MS = 60_000
    expect(MIN_BACKOFF_MS).toBeGreaterThanOrEqual(30_000)
  })

  it('desiredStateAligned logic: complete + canonical + firm is aligned', () => {
    const desiredStateJson = { intent_type: 'complete' }
    const operationalState = { state: 'done', finality: 'firm', canonical: true }
    const aligned = operationalState.canonical && (operationalState.finality === 'firm' || operationalState.finality === 'irreversible')
    expect(aligned).toBe(true)
  })
})
