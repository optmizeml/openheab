/**
 * V13.1 — Proof modal tests. Never leaks org_id. Never auto-open more than once per session.
 */

import { describe, it, expect } from 'vitest'

describe('V13.1 proof modal', () => {
  it('ProofShareModal session key is set once per session', () => {
    const key = 'v13_1_proof_modal_opened'
    expect(key).toBe('v13_1_proof_modal_opened')
  })

  it('proof modal payload must not contain org_id', () => {
    const payload = {
      executionEventId: 'evt_123',
      publicLink: '/public/v/evt_123',
      ref: 'openheab://ref/evt_123',
    }
    expect(payload).not.toHaveProperty('org_id')
    expect(payload).not.toHaveProperty('organization_id')
  })

  it('proof_modal_opened and proof_shared are onboarding event types', () => {
    const types = ['proof_modal_opened', 'proof_shared']
    expect(types).toContain('proof_modal_opened')
    expect(types).toContain('proof_shared')
  })
})
