/**
 * V7 — Copy Simplification Tests
 */

import { describe, it, expect } from 'vitest'
import { simplifyCopy, getSimplifiedTerm } from '@/lib/copy/v7-simplified'

describe('V7 Copy Simplification', () => {
  it('should replace technical terms with simple language', () => {
    expect(simplifyCopy('Execution plane')).toBe('System')
    expect(simplifyCopy('Action family')).toBe('Type of task')
    expect(simplifyCopy('Authority granted')).toBe('Handled automatically')
    expect(simplifyCopy('Operational state')).toBe('Status')
  })

  it('should handle case variations', () => {
    expect(simplifyCopy('execution plane')).toBe('system')
    expect(simplifyCopy('EXECUTION PLANE')).toBe('EXECUTION PLANE') // Only exact matches
  })

  it('should get simplified term directly', () => {
    expect(getSimplifiedTerm('Execution plane')).toBe('System')
    expect(getSimplifiedTerm('Action family')).toBe('Type of task')
  })
})
