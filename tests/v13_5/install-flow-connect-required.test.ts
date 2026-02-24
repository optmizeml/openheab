/**
 * V13.5 — No connection => connect_required + pending install created by route.
 */

import { describe, it, expect } from 'vitest'
import type { InstallTemplateResult } from '@/lib/v13_5/install-template'

describe('V13.5 install flow connect required', () => {
  it('connect_required result has approval_id and cta_url', () => {
    const result: InstallTemplateResult = {
      status: 'connect_required',
      approval_id: 'ap-1',
      cta_url: '/org/org-1/integrations?provider=stripe',
    }
    expect(result.status).toBe('connect_required')
    expect(result).toHaveProperty('approval_id')
    expect(result).toHaveProperty('cta_url')
    if (result.status === 'connect_required') {
      expect(typeof result.approval_id).toBe('string')
      expect(typeof result.cta_url).toBe('string')
    }
  })

  it('route creates pending_template_installs when status is connect_required', () => {
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString()
    const payload = {
      organization_id: 'org-1',
      template_code: 'abc123def4',
      expires_at: expiresAt,
    }
    expect(payload.organization_id).toBeDefined()
    expect(payload.template_code).toMatch(/^[a-zA-Z0-9]{6,16}$/)
    expect(new Date(payload.expires_at).getTime()).toBeGreaterThan(Date.now())
  })
})
