/**
 * ExecutionOS v3.3 — Life area assignment by subject_type. Deterministic.
 */

import { describe, it, expect } from 'vitest'
import { subjectTypeToAreaType } from '@/lib/operator/life-areas'

describe('life-area-assignment', () => {
  it('billing_profile maps to finance', () => {
    expect(subjectTypeToAreaType('billing_profile')).toBe('finance')
  })

  it('ticket and support map to support', () => {
    expect(subjectTypeToAreaType('ticket')).toBe('support')
    expect(subjectTypeToAreaType('support')).toBe('support')
  })

  it('repo and deploy map to work', () => {
    expect(subjectTypeToAreaType('repo')).toBe('work')
    expect(subjectTypeToAreaType('deploy')).toBe('work')
  })

  it('fallback is work', () => {
    expect(subjectTypeToAreaType('unknown')).toBe('work')
  })
})
