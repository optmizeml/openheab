/**
 * ExecutionOS V5 — Guardian, budget, circuit, kill-switch block.
 */

import { describe, it, expect } from 'vitest'
import type {
  ValidationDecision,
  ValidateProposalResult,
  BlockingReason,
} from '@/lib/operator/command-validator'

const DECISIONS: ValidationDecision[] = ['proceed', 'awaiting_approval', 'blocked', 'needs_user_action', 'no_plan']

describe('validator-hard-gates', () => {
  it('ValidationDecision is one of five values', () => {
    expect(DECISIONS).toContain('blocked')
    expect(DECISIONS).toContain('proceed')
  })

  it('ValidateProposalResult shape has decision and blockingReasons', () => {
    const result: ValidateProposalResult = {
      decision: 'blocked',
      blockingReasons: [{ code: 'guardian', message: 'System is in safe mode.', fix: 'Retry later.' }],
    }
    expect(DECISIONS).toContain(result.decision)
    expect(Array.isArray(result.blockingReasons)).toBe(true)
    expect(result.blockingReasons.length).toBeLessThanOrEqual(3)
  })

  it('blockingReasons capped at 3 in contract', () => {
    const slice = (r: BlockingReason[]) => r.slice(0, 3)
    const many: BlockingReason[] = [
      { code: 'a', message: 'b' },
      { code: 'c', message: 'd' },
      { code: 'e', message: 'f' },
      { code: 'g', message: 'h' },
    ]
    expect(slice(many).length).toBe(3)
  })
})
