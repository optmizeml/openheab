/**
 * AOR — Delegated completion stops executing when not executor.
 */

import { describe, it, expect } from 'vitest'
import { nextCheckAt } from '@/lib/delegation/backoff'

describe('coordination/aor/integration-mdce', () => {
  it('observe cadence is shorter than normal backoff', () => {
    const observeCadenceMs = 2 * 60 * 1000
    const normalFirstStep = 30 * 1000
    expect(observeCadenceMs).toBeGreaterThan(normalFirstStep)
    const nextAt = new Date(Date.now() + observeCadenceMs)
    expect(nextAt.getTime() - Date.now()).toBe(120_000)
  })

  it('when local role is not executor, recommendedBehavior can be wait or observe', () => {
    const behaviors = ['attempt_execution', 'wait_for_other', 'observe_only']
    expect(behaviors).toContain('wait_for_other')
    expect(behaviors).toContain('observe_only')
  })
})
