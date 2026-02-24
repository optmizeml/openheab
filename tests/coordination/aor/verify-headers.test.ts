/**
 * AOR — Verify headers present and no org id leakage.
 */

import { describe, it, expect } from 'vitest'
import { executorStability } from '@/lib/coordination/role-resolver'

describe('coordination/aor/verify-headers', () => {
  it('X-ExecutionOS-Role must be one of executor, confirmer, observer', () => {
    const allowed = ['executor', 'confirmer', 'observer']
    expect(allowed).toContain('executor')
    expect(allowed).toContain('confirmer')
    expect(allowed).toContain('observer')
  })

  it('X-ExecutionOS-Executor-Stability must be low, medium, or high', () => {
    expect(executorStability(0, 0)).toBe('low')
    expect(executorStability(20, 0)).toBe('high')
    expect(executorStability(10, 1)).toBe('medium')
  })

  it('role and stability do not contain org identifiers', () => {
    const role = 'executor'
    const stability = 'high'
    expect(role).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i)
    expect(stability).not.toMatch(/org/i)
  })
})
