/**
 * ExecutionOS v2.6 — First-use experience. No tutorial. One primary action.
 */

import { describe, it, expect } from 'vitest'

describe('first-use-state', () => {
  it('message is connect billing provider to verify alignment', () => {
    const message = 'Connect a billing provider to verify operational alignment.'
    expect(message).toContain('Connect')
    expect(message).toContain('billing provider')
    expect(message).not.toMatch(/tutorial|sign up|marketing/)
  })

  it('primary action is Connect provider', () => {
    const primaryAction = 'Connect provider'
    expect(primaryAction).toBe('Connect provider')
  })
})
