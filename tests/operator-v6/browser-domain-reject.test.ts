/**
 * V6 — Browser Domain Reject Tests
 */

import { describe, it, expect } from 'vitest'
import { isDomainAllowedForSystem } from '@/lib/sidecar/browser-domain-allowlist'
import { isValidSelector } from '@/lib/sidecar/browser-selector-registry'
import { createServiceClient } from '@/lib/supabase/service'

describe('V6 Browser Domain Rejection', () => {
  it('should reject browser tasks for disallowed domains', () => {
    // Allowed domains
    expect(isDomainAllowedForSystem('stripe', 'stripe.com')).toBe(true)
    expect(isDomainAllowedForSystem('slack', 'slack.com')).toBe(true)
    
    // Disallowed domains
    expect(isDomainAllowedForSystem('stripe', 'evil.com')).toBe(false)
    expect(isDomainAllowedForSystem('unknown-system', 'example.com')).toBe(false)
  })

  it('should reject free-form CSS selectors', async () => {
    const service = createServiceClient()
    
    // Valid selector from registry
    const valid = await isValidSelector(service, 'stripe', 'button[data-testid="submit"]')
    expect(valid).toBe(true)
    
    // Invalid free-form selector
    const invalid = await isValidSelector(service, 'stripe', '#custom-id .arbitrary-class')
    expect(invalid).toBe(false)
  })
})
