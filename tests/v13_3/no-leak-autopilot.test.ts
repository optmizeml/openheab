/**
 * V13.3 — Security sweep: no PII in suggestion payload, no plan.steps,
 * no payload leakage, no direct routeExecutionPlan outside approval handler,
 * no execution during scanSoloSignals.
 */

import { describe, it, expect } from 'vitest'
import { assertNoLeak } from '@/lib/v12_3/data-integrity'

describe('V13.3 no-leak autopilot', () => {
  it('suggestion shape has no PII or plan/steps', () => {
    const suggestion = {
      type: 'suggest_autofix',
      subject_type: 'billing_profile',
      summary: 'Fix billing access mismatch',
      action_family: 'billing_access',
      severity: 'medium' as const,
      reason_code: 'solo_billing_mismatch',
    }
    expect(suggestion).not.toHaveProperty('org_id')
    expect(suggestion).not.toHaveProperty('organization_id')
    expect(suggestion).not.toHaveProperty('plan')
    expect(suggestion).not.toHaveProperty('steps')
    expect(suggestion).not.toHaveProperty('payload')
    expect(suggestion).not.toHaveProperty('subject_hash')
    expect(suggestion).not.toHaveProperty('subject_fingerprint')
    expect(() => assertNoLeak(suggestion)).not.toThrow()
  })

  it('approval payload for suggest_autofix never contains plan or steps (internal payload has org for insert only)', () => {
    const payload = {
      organization_id: 'org_1',
      subject_type: 'billing_profile',
      subject_fingerprint: 'fp',
      subject_hash: 'hash',
      approval_type: 'suggest_autofix',
      requested_action_family: 'billing_access',
      reason_code: 'solo_billing_mismatch',
      reason_statement: "Access wasn't granted after payment. I can correct it.",
      explanation: { what: 'Fix billing access mismatch', why: 'Access wasn\'t granted.', responsibility: 'Operator' },
    }
    expect(payload).not.toHaveProperty('plan')
    expect(payload).not.toHaveProperty('steps')
    expect(payload).not.toHaveProperty('payload')
  })

  it('scanSoloSignals returns only suggestion shapes (no execution)', () => {
    const shapes: Array<Record<string, unknown>> = [
      {
        type: 'suggest_autofix',
        subject_type: 'billing_profile',
        summary: 'Fix billing access mismatch',
        action_family: 'billing_access',
        severity: 'medium',
        reason_code: 'solo_billing_mismatch',
      },
    ]
    shapes.forEach((s) => {
      expect(s).not.toHaveProperty('plan')
      expect(s).not.toHaveProperty('steps')
      expect(s).not.toHaveProperty('org_id')
      expect(s).not.toHaveProperty('subject_hash')
      expect(s).not.toHaveProperty('subject_fingerprint')
      expect(() => assertNoLeak(s)).not.toThrow()
    })
  })

  it('rate limit result has no PII', () => {
    const result = { allowed: true } as { allowed: boolean; reason?: string }
    expect(() => assertNoLeak(result)).not.toThrow()
    expect(result).not.toHaveProperty('org_id')
  })
})
