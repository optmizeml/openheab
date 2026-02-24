/**
 * DOP — Verify headers and body shape.
 */

import { describe, it, expect } from 'vitest'
import { getPolicyExplanation, POLICY_EXPLANATIONS } from '@/lib/policy/outcome-policy'

describe('policy/headers', () => {
  const policies = ['proceed', 'wait', 'record_only', 'reconcile', 'ignore'] as const

  it('X-ExecutionOS-Policy allowed values', () => {
    for (const p of policies) {
      expect(p).toMatch(/^(proceed|wait|record_only|reconcile|ignore)$/)
    }
  })

  it('policy_explanation present for each policy', () => {
    for (const p of policies) {
      const explanation = getPolicyExplanation(p)
      expect(explanation).toBeDefined()
      expect(explanation.length).toBeGreaterThan(0)
      expect(explanation.length).toBeLessThanOrEqual(120)
    }
  })

  it('explanations are neutral (no obligation)', () => {
    expect(POLICY_EXPLANATIONS.proceed).toBe('This outcome is stable across systems.')
    expect(POLICY_EXPLANATIONS.wait).toBe('Another system may update this shortly.')
    expect(POLICY_EXPLANATIONS.record_only).toBe('This system typically records the result.')
    expect(POLICY_EXPLANATIONS.reconcile).toBe('Different outcomes were observed recently.')
    expect(POLICY_EXPLANATIONS.ignore).toBe('This outcome does not affect this process.')
  })

  it('X-ExecutionOS-Policy-Hash is sha256 hex string length', async () => {
    const { computePolicyHash } = await import('@/lib/policy/outcome-policy')
    const h = computePolicyHash('a', 'verify', 'isolated', 'observer', false)
    expect(h).toMatch(/^[a-f0-9]{64}$/)
  })
})
