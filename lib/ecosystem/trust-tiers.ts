/**
 * ECOSYSTEM CONVERSION LAYER - Trust Tiers
 * 
 * PHASE 6: Organizations accumulate reliability scores
 */

import { createClient } from '@/lib/supabase/server'

export type TrustTier = 'trusted' | 'normal' | 'unknown' | 'flagged'

export interface OrganizationTrustTier {
  organizationId: string
  reliabilityScore: number // 0-100
  trustTier: TrustTier
  revokedAttestationsCount: number
  successfulGuaranteesCount: number
  remediationSpeedHours?: number
  policyComplianceScore: number
  totalAttestations: number
}

/**
 * Get trust tier for organization
 */
export async function getTrustTier(organizationId: string): Promise<OrganizationTrustTier> {
  const supabase = await createClient()

  const { data: tier } = await supabase
    .from('organization_trust_tiers')
    .select('*')
    .eq('organization_id', organizationId)
    .single()

  if (tier) {
    return mapToTrustTier(tier)
  }

  // Create default tier
  return await createDefaultTrustTier(organizationId)
}

/**
 * Calculate and update trust tier
 */
export async function calculateTrustTier(organizationId: string): Promise<OrganizationTrustTier> {
  const supabase = await createClient()

  // Get attestation statistics
  const { data: attestations } = await supabase
    .from('attestations')
    .select('id, revoked_at')
    .eq('organization_id', organizationId)

  const totalAttestations = attestations?.length || 0
  const revokedCount = attestations?.filter(a => a.revoked_at).length || 0

  // Get guarantee statistics
  const { data: orgMember } = await supabase
    .from('organization_members')
    .select('user_id')
    .eq('organization_id', organizationId)
    .limit(1)
    .single()

  let successfulGuarantees = 0
  if (orgMember) {
    const { data: guarantees } = await supabase
      .from('guarantees')
      .select('status')
      .eq('user_id', orgMember.user_id)
      .eq('status', 'active')

    successfulGuarantees = guarantees?.length || 0
  }

  // Calculate remediation speed (average hours to resolve)
  const { data: remediations } = await supabase
    .from('remediation_flows')
    .select('created_at, corrected_at')
    .eq('organization_id', organizationId)
    .not('corrected_at', 'is', null)

  let remediationSpeedHours: number | undefined
  if (remediations && remediations.length > 0) {
    const speeds = remediations.map(r => {
      const created = new Date(r.created_at).getTime()
      const corrected = new Date(r.corrected_at!).getTime()
      return (corrected - created) / (1000 * 60 * 60) // Convert to hours
    })
    remediationSpeedHours = speeds.reduce((a, b) => a + b, 0) / speeds.length
  }

  // Get policy compliance score
  const { data: compliance } = await supabase
    .from('protocol_compliance_reports')
    .select('compliance_score')
    .eq('organization_id', organizationId)
    .order('last_checked_at', { ascending: false })
    .limit(1)
    .single()

  const policyComplianceScore = parseFloat(compliance?.compliance_score || '100')

  // Calculate reliability score
  // Factors:
  // - Low revocation rate (40% weight)
  // - High guarantee success (30% weight)
  // - Fast remediation (20% weight)
  // - Policy compliance (10% weight)

  const revocationRate = totalAttestations > 0 ? (revokedCount / totalAttestations) * 100 : 0
  const revocationScore = Math.max(0, 100 - revocationRate * 2) // Penalize revocations heavily

  const guaranteeScore = Math.min(successfulGuarantees * 10, 100) // Up to 10 guarantees = 100

  const remediationScore = remediationSpeedHours
    ? Math.max(0, 100 - remediationSpeedHours * 2) // Faster = better, max 50 hours = 0
    : 100 // No remediations = perfect score

  const reliabilityScore = Math.round(
    revocationScore * 0.4 +
    guaranteeScore * 0.3 +
    remediationScore * 0.2 +
    policyComplianceScore * 0.1
  )

  // Determine trust tier
  let trustTier: TrustTier
  if (reliabilityScore >= 90 && revocationRate < 5 && remediationSpeedHours && remediationSpeedHours < 24) {
    trustTier = 'trusted'
  } else if (reliabilityScore >= 70 && revocationRate < 10) {
    trustTier = 'normal'
  } else if (reliabilityScore < 50 || revocationRate > 20) {
    trustTier = 'flagged'
  } else {
    trustTier = 'unknown'
  }

  // Update or create trust tier
  const { data: existing } = await supabase
    .from('organization_trust_tiers')
    .select('id')
    .eq('organization_id', organizationId)
    .single()

  const tierData = {
    organization_id: organizationId,
    reliability_score: reliabilityScore,
    trust_tier: trustTier,
    revoked_attestations_count: revokedCount,
    successful_guarantees_count: successfulGuarantees,
    remediation_speed_hours: remediationSpeedHours,
    policy_compliance_score: policyComplianceScore,
    total_attestations: totalAttestations,
    last_calculated_at: new Date().toISOString(),
  }

  if (existing) {
    await supabase
      .from('organization_trust_tiers')
      .update(tierData)
      .eq('id', existing.id)
  } else {
    await supabase
      .from('organization_trust_tiers')
      .insert(tierData)
  }

  return {
    organizationId,
    reliabilityScore,
    trustTier,
    revokedAttestationsCount: revokedCount,
    successfulGuaranteesCount: successfulGuarantees,
    remediationSpeedHours,
    policyComplianceScore,
    totalAttestations,
  }
}

/**
 * Create default trust tier
 */
async function createDefaultTrustTier(organizationId: string): Promise<OrganizationTrustTier> {
  return await calculateTrustTier(organizationId)
}

// Helper functions

function mapToTrustTier(row: any): OrganizationTrustTier {
  return {
    organizationId: row.organization_id,
    reliabilityScore: parseFloat(row.reliability_score),
    trustTier: row.trust_tier,
    revokedAttestationsCount: row.revoked_attestations_count,
    successfulGuaranteesCount: row.successful_guarantees_count,
    remediationSpeedHours: row.remediation_speed_hours ? parseFloat(row.remediation_speed_hours) : undefined,
    policyComplianceScore: parseFloat(row.policy_compliance_score),
    totalAttestations: row.total_attestations,
  }
}
