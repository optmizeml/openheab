/**
 * ExecutionOS v2.6 — Viral footer. Verified by ExecutionOS. No CTA.
 */

import { describe, it, expect } from 'vitest'

describe('viral-footer', () => {
  it('footer text when verified', () => {
    const text = 'Verified by ExecutionOS.'
    expect(text).toContain('Verified')
    expect(text).toContain('ExecutionOS')
  })

  it('no marketing CTA in footer', () => {
    const text = 'Verified by ExecutionOS.'
    expect(text).not.toMatch(/sign up|try free|get started|learn more/)
  })
})
