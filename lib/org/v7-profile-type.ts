/**
 * V7 — Organization Profile Type
 * solo | business | enterprise
 */

import type { SupabaseClient } from '@supabase/supabase-js'

export type OrgProfileType = 'solo' | 'business' | 'enterprise'

/**
 * Get organization profile type
 */
export async function getOrgProfileType(
  supabase: SupabaseClient,
  organizationId: string
): Promise<OrgProfileType> {
  const { data } = await supabase
    .from('organizations')
    .select('profile_type')
    .eq('id', organizationId)
    .maybeSingle()
  
  return (data?.profile_type as OrgProfileType) || 'solo'
}

/**
 * Check if organization is solo mode
 */
export async function isSoloMode(
  supabase: SupabaseClient,
  organizationId: string
): Promise<boolean> {
  const profileType = await getOrgProfileType(supabase, organizationId)
  return profileType === 'solo'
}

/**
 * Check if feature should be hidden for solo mode
 */
export function shouldHideForSolo(feature: string, profileType: OrgProfileType): boolean {
  if (profileType !== 'solo') return false
  
  const soloHiddenFeatures = [
    'audit_export',
    'sla_metrics',
    'cross_org_links',
    'contracts',
    'fragility_metrics',
    'health_dashboards',
  ]
  
  return soloHiddenFeatures.includes(feature)
}
