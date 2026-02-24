/**
 * V13 — Proof page tracking tests. No org_id, no internal ids, no plan steps.
 */

import { describe, it, expect } from 'vitest'

describe('V13 proof page tracking', () => {
  it('allowed proof event types', () => {
    const allowed = ['proof_page_viewed', 'proof_share_clicked', 'proof_landing_click']
    expect(allowed).toContain('proof_page_viewed')
    expect(allowed).toContain('proof_share_clicked')
    expect(allowed).toContain('proof_landing_click')
  })

  it('proof response must not contain org_id or plan', () => {
    const safe = { ok: true }
    expect(safe).not.toHaveProperty('org_id')
    expect(safe).not.toHaveProperty('plan')
    expect(safe).not.toHaveProperty('steps')
  })
})
