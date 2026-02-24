/**
 * AOR — Role learning: executions promote executor, confirmations promote confirmer, conflicts downgrade executor.
 */

import { describe, it, expect } from 'vitest'
import { inferRoleFromCounts } from '@/lib/coordination/role-learning'
import { getActionFamily } from '@/lib/coordination/action-family'

describe('coordination/aor/role-learning', () => {
  it('executions promote executor when >= 5 and executions > confirmations and conflict rate < 0.15', () => {
    const role = inferRoleFromCounts(6, 2, 0)
    expect(role).toBe('executor')
  })

  it('confirmations promote confirmer when >= 5 and executions < confirmations', () => {
    const role = inferRoleFromCounts(2, 6, 0)
    expect(role).toBe('confirmer')
  })

  it('conflicts downgrade: high conflict rate pushes to observer', () => {
    const role = inferRoleFromCounts(10, 1, 4)
    expect(role).toBe('observer')
  })

  it('observer when no threshold met', () => {
    expect(inferRoleFromCounts(2, 2, 0)).toBe('observer')
    expect(inferRoleFromCounts(4, 0, 0)).toBe('observer')
  })

  it('action family mapping is deterministic', () => {
    expect(getActionFamily('repair_drift')).toBe('repair_state')
    expect(getActionFamily('comment')).toBe('comment_only')
    expect(getActionFamily('update_state')).toBe('update_state')
    expect(getActionFamily('unknown_key')).toBe('update_state')
  })
})
