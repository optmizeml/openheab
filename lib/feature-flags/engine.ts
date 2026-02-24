/**
 * Feature Flag & Rollout Engine
 * 
 * Deterministic feature flag evaluation for controlled rollout.
 * No randomness - deterministic org hash bucket.
 */

import { createServiceClient } from '@/lib/supabase/service'
import { createHash } from 'crypto'

export interface FeatureFlag {
  key: string
  description: string | null
  enabled_globally: boolean
  rollout_percentage: number
}

export interface OrgFeatureOverride {
  organization_id: string
  feature_key: string
  forced_enabled: boolean | null
}

/**
 * Deterministic hash function for org + feature key.
 * Returns 0-99 bucket.
 */
function getOrgBucket(orgId: string, featureKey: string): number {
  const payload = `${orgId}|${featureKey}`
  const hash = createHash('sha256').update(payload).digest('hex')
  // Use first 8 hex chars (32 bits) for bucket
  const bucket = parseInt(hash.slice(0, 8), 16) % 100
  return bucket
}

/**
 * Check if feature is enabled for organization.
 * 
 * Logic:
 * 1. If org override exists → return forced_enabled
 * 2. If enabled_globally false → return false
 * 3. If rollout_percentage === 100 → true
 * 4. Deterministic org hash bucket: hash(orgId + featureKey) % 100 < rollout_percentage → true
 */
export async function isFeatureEnabledForOrg(
  orgId: string,
  featureKey: string
): Promise<boolean> {
  const supabase = createServiceClient()

  // Check org override first
  const { data: override } = await supabase
    .from('org_feature_overrides')
    .select('forced_enabled')
    .eq('organization_id', orgId)
    .eq('feature_key', featureKey)
    .maybeSingle()

  if (override && override.forced_enabled !== null) {
    return override.forced_enabled
  }

  // Check feature flag
  const { data: flag } = await supabase
    .from('feature_flags')
    .select('enabled_globally, rollout_percentage')
    .eq('key', featureKey)
    .maybeSingle()

  if (!flag) {
    // Feature flag doesn't exist → disabled
    return false
  }

  // If not enabled globally, return false
  if (!flag.enabled_globally) {
    return false
  }

  // If 100% rollout, return true
  if (flag.rollout_percentage === 100) {
    return true
  }

  // Deterministic bucket check
  const bucket = getOrgBucket(orgId, featureKey)
  return bucket < flag.rollout_percentage
}

/**
 * Check if org is in canary cohort.
 */
export async function isCanaryOrg(orgId: string, cohort?: string): Promise<boolean> {
  const supabase = createServiceClient()
  const query = supabase
    .from('canary_orgs')
    .select('cohort')
    .eq('organization_id', orgId)

  if (cohort) {
    query.eq('cohort', cohort)
  }

  const { data } = await query.maybeSingle()
  return !!data
}

/**
 * Check if feature is enabled for org (with canary check).
 * If feature is experimental (rollout < 100), only allow canary orgs.
 */
export async function isFeatureEnabledForOrgWithCanary(
  orgId: string,
  featureKey: string
): Promise<boolean> {
  const supabase = createServiceClient()

  // Check feature flag
  const { data: flag } = await supabase
    .from('feature_flags')
    .select('enabled_globally, rollout_percentage')
    .eq('key', featureKey)
    .maybeSingle()

  if (!flag) {
    return false
  }

  // If rollout < 100, check canary status
  if (flag.rollout_percentage < 100) {
    const isCanary = await isCanaryOrg(orgId)
    if (!isCanary) {
      // Not in canary → check org override
      const { data: override } = await supabase
        .from('org_feature_overrides')
        .select('forced_enabled')
        .eq('organization_id', orgId)
        .eq('feature_key', featureKey)
        .maybeSingle()

      if (override && override.forced_enabled === true) {
        // Explicit override allows non-canary
        return true
      }
      return false
    }
  }

  // Use standard logic
  return isFeatureEnabledForOrg(orgId, featureKey)
}
