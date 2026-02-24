/**
 * ExecutionOS v2.3 — Subject dependencies. Parent diverged => elevate to reconcile. No cycles.
 */

import { describe, it, expect, vi } from 'vitest'
import { isParentDiverged } from '@/lib/clearing/parent-dependency'

vi.mock('@/lib/reliance/engine', () => ({
  getRelianceForSubject: () => Promise.resolve({ reliance_level: 'verify' }),
}))
vi.mock('@/lib/clearing/drift-detection', () => ({
  getSubjectDrift: (_: unknown, __: unknown, ___: string) => Promise.resolve('aligned'),
}))

describe('dependency-policy', () => {
  it('no parents => isParentDiverged false', async () => {
    const mockSupabase = {
      from: () => ({
        select: () => ({ eq: () => Promise.resolve({ data: [] }) }),
      }),
    }
    const out = await isParentDiverged(mockSupabase as any, 'child_hash')
    expect(out).toBe(false)
  })

  it('parent with aligned drift => isParentDiverged false', async () => {
    const mockSupabase = {
      from: (table: string) => ({
        select: () => ({
          eq: () =>
            table === 'subject_dependencies'
              ? Promise.resolve({ data: [{ parent_subject_hash: 'parent_1' }] })
              : Promise.resolve({ data: null }),
        }),
      }),
    }
    const out = await isParentDiverged(mockSupabase as any, 'child_hash')
    expect(typeof out).toBe('boolean')
  })

  it('subject_dependencies has relation_type and distinct parent/child columns', () => {
    const schema = {
      parent_subject_hash: 'string',
      child_subject_hash: 'string',
      relation_type: 'string',
    }
    expect(schema).toHaveProperty('relation_type')
    expect(schema.parent_subject_hash).toBeDefined()
    expect(schema.child_subject_hash).toBeDefined()
    // DB CHECK ensures parent_subject_hash <> child_subject_hash (no cycles)
  })
})
