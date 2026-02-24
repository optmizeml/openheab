/**
 * Tests for Feature Flag Engine (v1.10.1)
 * 
 * Tests deterministic feature flag evaluation, org overrides, and rollout percentage.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'
import { isFeatureEnabledForOrg, isCanaryOrg, isFeatureEnabledForOrgWithCanary } from '@/lib/feature-flags/engine'
import { createServiceClient } from '@/lib/supabase/service'

vi.mock('@/lib/supabase/service', () => ({
  createServiceClient: vi.fn(),
}))

describe('Feature Flag Engine', () => {
  const mockSupabase = {
    from: vi.fn(),
  }

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(createServiceClient).mockReturnValue(mockSupabase as any)
  })

  it('returns false if feature flag does not exist', async () => {
    const overrideChain = {
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: null }),
    }
    const flagChain = {
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: null }),
    }
    mockSupabase.from = vi.fn().mockImplementation((table) => {
      if (table === 'org_feature_overrides') {
        return { select: vi.fn().mockReturnValue(overrideChain) }
      }
      return { select: vi.fn().mockReturnValue(flagChain) }
    })

    const result = await isFeatureEnabledForOrg('org-123', 'nonexistent_feature')
    expect(result).toBe(false)
  })

  it('returns false if feature is not enabled globally', async () => {
    const overrideChain = {
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: null }),
    }
    const flagChain = {
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: { enabled_globally: false, rollout_percentage: 50 },
      }),
    }
    mockSupabase.from = vi.fn().mockImplementation((table) => {
      if (table === 'org_feature_overrides') {
        return { select: vi.fn().mockReturnValue(overrideChain) }
      }
      return { select: vi.fn().mockReturnValue(flagChain) }
    })

    const result = await isFeatureEnabledForOrg('org-123', 'test_feature')
    expect(result).toBe(false)
  })

  it('returns true if rollout_percentage is 100', async () => {
    const overrideChain = {
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: null }),
    }
    const flagChain = {
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: { enabled_globally: true, rollout_percentage: 100 },
      }),
    }
    mockSupabase.from = vi.fn().mockImplementation((table) => {
      if (table === 'org_feature_overrides') {
        return { select: vi.fn().mockReturnValue(overrideChain) }
      }
      return { select: vi.fn().mockReturnValue(flagChain) }
    })

    const result = await isFeatureEnabledForOrg('org-123', 'test_feature')
    expect(result).toBe(true)
  })

  it('returns deterministic result based on org hash bucket', async () => {
    const overrideChain = {
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: null }),
    }
    const flagChain = {
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: { enabled_globally: true, rollout_percentage: 50 },
      }),
    }
    mockSupabase.from = vi.fn().mockImplementation((table) => {
      if (table === 'org_feature_overrides') {
        return { select: vi.fn().mockReturnValue(overrideChain) }
      }
      return { select: vi.fn().mockReturnValue(flagChain) }
    })

    // Same org + feature should always return same result
    const result1 = await isFeatureEnabledForOrg('org-123', 'test_feature')
    const result2 = await isFeatureEnabledForOrg('org-123', 'test_feature')
    expect(result1).toBe(result2)
  })

  it('respects org override (forced_enabled = true)', async () => {
    const overrideChain = {
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: { forced_enabled: true },
      }),
    }
    const flagChain = {
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: { enabled_globally: false, rollout_percentage: 0 },
      }),
    }
    mockSupabase.from = vi.fn().mockImplementation((table) => {
      if (table === 'org_feature_overrides') {
        return { select: vi.fn().mockReturnValue(overrideChain) }
      }
      return { select: vi.fn().mockReturnValue(flagChain) }
    })

    const result = await isFeatureEnabledForOrg('org-123', 'test_feature')
    expect(result).toBe(true)
  })

  it('respects org override (forced_enabled = false)', async () => {
    const overrideChain = {
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: { forced_enabled: false },
      }),
    }
    const flagChain = {
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: { enabled_globally: true, rollout_percentage: 100 },
      }),
    }
    mockSupabase.from = vi.fn().mockImplementation((table) => {
      if (table === 'org_feature_overrides') {
        return { select: vi.fn().mockReturnValue(overrideChain) }
      }
      return { select: vi.fn().mockReturnValue(flagChain) }
    })

    const result = await isFeatureEnabledForOrg('org-123', 'test_feature')
    expect(result).toBe(false)
  })

  it('checks canary org membership', async () => {
    const selectMock = vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        maybeSingle: vi.fn().mockResolvedValue({
          data: { cohort: 'alpha' },
        }),
      }),
    })
    mockSupabase.from = vi.fn().mockReturnValue({ select: selectMock })

    const result = await isCanaryOrg('org-123')
    expect(result).toBe(true)
  })

  it('returns false for non-canary org', async () => {
    const selectMock = vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        maybeSingle: vi.fn().mockResolvedValue({ data: null }),
      }),
    })
    mockSupabase.from = vi.fn().mockReturnValue({ select: selectMock })

    const result = await isCanaryOrg('org-123')
    expect(result).toBe(false)
  })

  it('allows experimental features only for canary orgs', async () => {
    const canarySelectMock = vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        maybeSingle: vi.fn().mockResolvedValue({ data: null }), // Not a canary org
      }),
    })
    const overrideSelectMock = vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          maybeSingle: vi.fn().mockResolvedValue({ data: null }),
        }),
      }),
    })
    const flagSelectMock = vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        maybeSingle: vi.fn().mockResolvedValue({
          data: { enabled_globally: true, rollout_percentage: 50 },
        }),
      }),
    })
    mockSupabase.from = vi.fn().mockImplementation((table) => {
      if (table === 'canary_orgs') {
        return { select: canarySelectMock }
      }
      if (table === 'org_feature_overrides') {
        return { select: overrideSelectMock }
      }
      return { select: flagSelectMock }
    })

    // Experimental feature should be blocked for non-canary org
    const result = await isFeatureEnabledForOrgWithCanary('org-123', 'experimental_feature')
    expect(result).toBe(false)
  })
})
