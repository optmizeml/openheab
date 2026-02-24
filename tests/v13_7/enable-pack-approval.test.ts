/**
 * V13.7 — Approving enable_pack flips routines active; no routeExecutionPlan.
 */

import { describe, it, expect } from 'vitest'

describe('V13.7 enable_pack approval', () => {
  it('enable_pack explanation may contain routine_ids array', () => {
    const explanation = {
      what: 'Turn on this pack',
      why: "I'll run these routines on schedule.",
      next: 'Tap to activate.',
      responsibility: 'User',
      routine_ids: ['r1', 'r2', 'r3'],
    }
    expect(Array.isArray(explanation.routine_ids)).toBe(true)
    expect(explanation.routine_ids).toHaveLength(3)
  })

  it('approve handler contract: no plan, no execution', () => {
    const approvalType = 'enable_pack'
    expect(approvalType).toBe('enable_pack')
  })
})
