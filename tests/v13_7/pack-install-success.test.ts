/**
 * V13.7 — Ready state => awaiting_approval + no plan/steps/payload in response.
 */

import { describe, it, expect } from 'vitest'
import { assertNoLeak } from '@/lib/v12_3/data-integrity'
import type { PackInstallResult } from '@/lib/v13_7/pack-install'

describe('V13.7 pack install success', () => {
  it('awaiting_approval result has approval_id and routine_ids_count only', () => {
    const result: PackInstallResult = {
      status: 'awaiting_approval',
      approval_id: 'ap-1',
      routine_ids_count: 3,
    }
    expect(result.status).toBe('awaiting_approval')
    expect(result).not.toHaveProperty('plan')
    expect(result).not.toHaveProperty('steps')
    expect(result).not.toHaveProperty('payload')
    expect(result).not.toHaveProperty('routine_ids')
    if (result.status === 'awaiting_approval') {
      expect(typeof result.approval_id).toBe('string')
      expect(typeof result.routine_ids_count).toBe('number')
    }
  })

  it('success response shape passes assertNoLeak', () => {
    const response = {
      status: 'awaiting_approval',
      approval_id: 'ap-1',
      routine_ids_count: 2,
    }
    expect(() => assertNoLeak(response)).not.toThrow()
  })
})
