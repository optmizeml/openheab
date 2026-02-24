/**
 * Tests for Canary Rollout Gating (v1.10.1)
 * 
 * Tests canary org checks and experimental feature gating.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'
import { isCanaryOrg, isFeatureEnabledForOrgWithCanary } from '@/lib/feature-flags/engine'
import { createServiceClient } from '@/lib/supabase/service'

vi.mock('@/lib/supabase/service', () => ({
  createServiceClient: vi.fn(),
}))

describe('Canary Rollout Gating', () => {
  const mockSupabase = {
    from: vi.fn(),
  }

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(createServiceClient).mockReturnValue(mockSupabase as any)
  })

  it('identifies canary org in alpha cohort', async () => {
    const chain = {
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: { cohort: 'alpha' },
      }),
    }
    mockSupabase.from = vi.fn().mockReturnValue({ select: vi.fn().mockReturnValue(chain) })

    const result = await isCanaryOrg('org-123')
    expect(result).toBe(true)
  })

  it('identifies canary org in beta cohort', async () => {
    const chain = {
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: { cohort: 'beta' },
      }),
    }
    mockSupabase.from = vi.fn().mockReturnValue({ select: vi.fn().mockReturnValue(chain) })

    const result = await isCanaryOrg('org-123')
    expect(result).toBe(true)
  })

  it('returns false for non-canary org', async () => {
    const chain = {
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: null }),
    }
    mockSupabase.from = vi.fn().mockReturnValue({ select: vi.fn().mockReturnValue(chain) })

    const result = await isCanaryOrg('org-123')
    expect(result).toBe(false)
  })

  it('allows experimental feature for canary org with override', async () => {
    const canaryChain = {
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: { cohort: 'alpha' },
      }),
    }
    const overrideChain = {
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: { forced_enabled: true }, // Explicit override
      }),
    }
    const flagChain = {
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: { enabled_globally: true, rollout_percentage: 10 }, // Experimental, 10% rollout
      }),
    }
    mockSupabase.from = vi.fn().mockImplementation((table) => {
      if (table === 'canary_orgs') {
        return { select: vi.fn().mockReturnValue(canaryChain) }
      }
      if (table === 'org_feature_overrides') {
        return { select: vi.fn().mockReturnValue(overrideChain) }
      }
      return { select: vi.fn().mockReturnValue(flagChain) }
    })

    const result = await isFeatureEnabledForOrgWithCanary('org-123', 'experimental_feature')
    expect(result).toBe(true) // Override allows it
  })

  it('blocks experimental feature for non-canary org', async () => {
    const canaryChain = {
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: null }), // Not a canary org
    }
    const overrideChain = {
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: null }),
    }
    const flagChain = {
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: { enabled_globally: true, rollout_percentage: 0 }, // Experimental, 0% rollout
      }),
    }
    mockSupabase.from = vi.fn().mockImplementation((table) => {
      if (table === 'canary_orgs') {
        return { select: vi.fn().mockReturnValue(canaryChain) }
      }
      if (table === 'org_feature_overrides') {
        return { select: vi.fn().mockReturnValue(overrideChain) }
      }
      return { select: vi.fn().mockReturnValue(flagChain) }
    })

    const result = await isFeatureEnabledForOrgWithCanary('org-123', 'experimental_feature')
    expect(result).toBe(false)
  })

  it('allows feature with 100% rollout regardless of canary status', async () => {
    const canaryChain = {
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: null }), // Not a canary org
    }
    const overrideChain = {
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: null }),
    }
    const flagChain = {
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: { enabled_globally: true, rollout_percentage: 100 }, // GA feature
      }),
    }
    mockSupabase.from = vi.fn().mockImplementation((table) => {
      if (table === 'canary_orgs') {
        return { select: vi.fn().mockReturnValue(canaryChain) }
      }
      if (table === 'org_feature_overrides') {
        return { select: vi.fn().mockReturnValue(overrideChain) }
      }
      return { select: vi.fn().mockReturnValue(flagChain) }
    })

    const result = await isFeatureEnabledForOrgWithCanary('org-123', 'ga_feature')
    expect(result).toBe(true)
  })
})
