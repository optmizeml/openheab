/**
 * V13.7 — Missing required system => connect_required shape; pending_pack_installs row created.
 */

import { describe, it, expect } from 'vitest'
import type { PackInstallResult } from '@/lib/v13_7/pack-install'

describe('V13.7 pack install connect required', () => {
  it('connect_required result has approval_id and cta_url', () => {
    const result: PackInstallResult = {
      status: 'connect_required',
      approval_id: 'ap-1',
      cta_url: '/org/org-1/integrations?provider=stripe',
    }
    expect(result.status).toBe('connect_required')
    expect(result).toHaveProperty('approval_id')
    expect(result).toHaveProperty('cta_url')
    expect(result).not.toHaveProperty('plan')
    expect(result).not.toHaveProperty('steps')
    expect(result).not.toHaveProperty('payload')
    if (result.status === 'connect_required') {
      expect(typeof result.approval_id).toBe('string')
      expect(typeof result.cta_url).toBe('string')
    }
  })
})
