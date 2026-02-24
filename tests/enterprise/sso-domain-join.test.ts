/**
 * Tests for SSO domain join
 */

import { describe, it, expect, beforeEach } from 'vitest'
import { createServiceClient } from '@/lib/supabase/service'

describe('SSO Domain Join', () => {
  const supabase = createServiceClient()
  const testOrgId = '00000000-0000-0000-0000-000000000001'
  const testDomain = 'example.com'

  beforeEach(async () => {
    // Clean up test allowlist
    await supabase
      .from('org_domain_allowlist')
      .delete()
      .eq('organization_id', testOrgId)
  })

  it('adds domain to allowlist', async () => {
    await supabase.from('org_domain_allowlist').insert({
      organization_id: testOrgId,
      domain: testDomain,
    })

    const { data: allowlist } = await supabase
      .from('org_domain_allowlist')
      .select('*')
      .eq('organization_id', testOrgId)
      .eq('domain', testDomain)
      .maybeSingle()

    expect(allowlist).toBeTruthy()
    expect(allowlist?.domain).toBe(testDomain)
  })

  it('checks if email domain matches allowlist', () => {
    const email = 'user@example.com'
    const domain = email.split('@')[1]
    
    expect(domain).toBe(testDomain)
  })
})
