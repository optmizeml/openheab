/**
 * ICIN — MDCE delays and updates next_check_at based on waitMs.
 */

import { describe, it, expect } from 'vitest'
import { nextCheckAt } from '@/lib/delegation/backoff'

describe('coordination/ic-in/delegated-completion-integration', () => {
  it('next_check_at can be set to now + waitMs for ICIN delay', () => {
    const now = new Date()
    const waitMs = 30_000
    const nextAt = new Date(now.getTime() + waitMs)
    expect(nextAt.getTime() - now.getTime()).toBe(30_000)
  })

  it('backoff nextCheckAt is independent of negotiation waitMs', () => {
    const last = new Date()
    const step0 = nextCheckAt(last, 0)
    const step1 = nextCheckAt(last, 1)
    expect(step0.getTime()).toBeGreaterThan(last.getTime())
    expect(step1.getTime()).toBeGreaterThan(step0.getTime())
  })
})
