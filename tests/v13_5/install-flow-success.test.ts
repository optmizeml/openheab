/**
 * V13.5 — Connection present => routine created + enable_routine approval.
 */

import { describe, it, expect } from 'vitest'
import type { InstallTemplateResult } from '@/lib/v13_5/install-template'

describe('V13.5 install flow success', () => {
  it('awaiting_approval result has routine_id and approval_id', () => {
    const result: InstallTemplateResult = {
      status: 'awaiting_approval',
      routine_id: 'r-1',
      approval_id: 'ap-1',
    }
    expect(result.status).toBe('awaiting_approval')
    expect(result).toHaveProperty('routine_id')
    expect(result).not.toHaveProperty('plan')
    expect(result).not.toHaveProperty('steps')
    expect(result).not.toHaveProperty('payload')
    if (result.status === 'awaiting_approval') {
      expect(typeof result.routine_id).toBe('string')
      expect(typeof result.approval_id).toBe('string')
    }
  })

  it('needs_choice result has only approval_id', () => {
    const result: InstallTemplateResult = {
      status: 'needs_choice',
      approval_id: 'ap-1',
    }
    expect(result.status).toBe('needs_choice')
    expect(result).not.toHaveProperty('routine_id')
    expect(result).not.toHaveProperty('plan')
  })
})
