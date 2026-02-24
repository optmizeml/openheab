/**
 * ExecutionOS V5 — Invalid proposal -> approval (requires_input).
 */

import { describe, it, expect } from 'vitest'
import { validateProposal } from '@/lib/agent/schema'

describe('proposal-schema-validation', () => {
  it('valid proposal passes', () => {
    const valid = {
      goal: 'Fix billing access',
      subject: null,
      systems: ['stripe'],
      risk_level: 'low',
      approval_mode: 'confirm_once',
      steps: [],
      notes: [],
    }
    const r = validateProposal(valid)
    expect(r.success).toBe(true)
  })

  it('invalid proposal fails schema', () => {
    const invalid = { goal: 123, systems: 'stripe' }
    const r = validateProposal(invalid)
    expect(r.success).toBe(false)
  })

  it('goal over 80 chars fails', () => {
    const long = {
      goal: 'a'.repeat(81),
      subject: null,
      systems: [],
      risk_level: 'low',
      approval_mode: 'auto',
      steps: [],
      notes: [],
    }
    const r = validateProposal(long)
    expect(r.success).toBe(false)
  })
})
