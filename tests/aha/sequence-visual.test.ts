/**
 * ExecutionOS v2.6 — Sequence strip. Filled / hollow / diverged.
 */

import { describe, it, expect } from 'vitest'
import { billingSequenceSteps } from '@/components/public/SequenceStrip'

describe('sequence-visual', () => {
  it('billing sequence has Payment, Subscription, Access', () => {
    const steps = billingSequenceSteps('active')
    expect(steps.map((s) => s.label)).toEqual(['Payment', 'Subscription', 'Access'])
  })

  it('completed status when granted', () => {
    const steps = billingSequenceSteps('granted')
    expect(steps.every((s) => s.status === 'completed' || s.status === 'missing')).toBe(true)
  })

  it('diverged when revoked', () => {
    const steps = billingSequenceSteps('revoked')
    const access = steps.find((s) => s.label === 'Access')
    expect(access?.status).toBe('diverged')
  })
})
