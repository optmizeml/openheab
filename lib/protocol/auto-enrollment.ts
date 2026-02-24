/**
 * PROTOCOL / STANDARDIZATION ENGINE - Auto-Enrollment
 * 
 * PHASE 5: Auto-enroll organizations into protocols
 */

import { createClient } from '@/lib/supabase/server'
import { getProtocolSpec } from './protocol-spec'
import { createCommitment } from '@/lib/commitment/commitment-model'
import { createCommitmentsFromGuarantee } from '@/lib/commitment/guarantee-fusion'

/**
 * Enroll organization in protocol
 */
export async function enrollOrganizationInProtocol(
  organizationId: string,
  protocolSpecId: string,
  autoEnrolled: boolean = false,
  config?: Record<string, any>
): Promise<void> {
  const supabase = await createClient()

  // Check if already enrolled
  const { data: existing } = await supabase
    .from('organization_protocol_enrollments')
    .select('id')
    .eq('organization_id', organizationId)
    .eq('protocol_spec_id', protocolSpecId)
    .single()

  if (existing) {
    return // Already enrolled
  }

  // Get protocol spec
  const protocolSpec = await getProtocolSpec(protocolSpecId)
  if (!protocolSpec) {
    throw new Error('Protocol spec not found')
  }

  // Create enrollment
  await supabase
    .from('organization_protocol_enrollments')
    .insert({
      organization_id: organizationId,
      protocol_spec_id: protocolSpecId,
      auto_enrolled: autoEnrolled,
      enrollment_config: config || {},
      status: 'active',
    })

  // Auto-create required commitments
  await createRequiredCommitments(organizationId, protocolSpec)

  // Auto-create required guarantees
  await createRequiredGuarantees(organizationId, protocolSpec)

  // Set monitoring schedules
  await setMonitoringSchedules(organizationId, protocolSpec)

  // Set authority routing defaults
  await setAuthorityRoutingDefaults(organizationId, protocolSpec)
}

/**
 * Create required commitments
 */
async function createRequiredCommitments(
  organizationId: string,
  protocolSpec: any
): Promise<void> {
  for (const commitmentType of protocolSpec.requiredCommitments) {
    // Map commitment type to actual commitment
    if (commitmentType === 'monthly_invoice') {
      // Check if already exists
      const supabase = await createClient()
      const { data: existing } = await supabase
        .from('commitments')
        .select('id')
        .eq('organization_id', organizationId)
        .ilike('title', '%invoice%')
        .single()

      if (!existing) {
        await createCommitment(organizationId, {
          title: 'Monthly invoice collection',
          category: 'billing',
          expectedCadence: 'recurring',
          expectedNextOccurrence: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
          toleranceWindowHours: 48,
          ownerType: 'vendor',
          source: 'manual',
          metadata: {
            protocol_spec_id: protocolSpec.id,
            commitment_type: commitmentType,
          },
        })
      }
    } else if (commitmentType === 'renewal_notification') {
      const supabase = await createClient()
      const { data: existing } = await supabase
        .from('commitments')
        .select('id')
        .eq('organization_id', organizationId)
        .ilike('title', '%renewal%')
        .single()

      if (!existing) {
        await createCommitment(organizationId, {
          title: 'Renewal notification and approval',
          category: 'billing',
          expectedCadence: 'recurring',
          expectedNextOccurrence: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
          toleranceWindowHours: 24,
          ownerType: 'vendor',
          source: 'manual',
          metadata: {
            protocol_spec_id: protocolSpec.id,
            commitment_type: commitmentType,
          },
        })
      }
    }
  }
}

/**
 * Create required guarantees
 */
async function createRequiredGuarantees(
  organizationId: string,
  protocolSpec: any
): Promise<void> {
  const supabase = await createClient()

  // Get user ID from organization
  const { data: orgMember } = await supabase
    .from('organization_members')
    .select('user_id')
    .eq('organization_id', organizationId)
    .limit(1)
    .single()

  if (!orgMember) {
    return
  }

  for (const guaranteeType of protocolSpec.requiredGuarantees) {
    // Check if guarantee already exists
    const { data: existing } = await supabase
      .from('guarantees')
      .select('id')
      .eq('user_id', orgMember.user_id)
      .eq('type', guaranteeType)
      .single()

    if (!existing) {
      // Create guarantee
      const { data: guarantee } = await supabase
        .from('guarantees')
        .insert({
          user_id: orgMember.user_id,
          type: guaranteeType,
          description: `Protocol requirement: ${guaranteeType}`,
          scope: {},
          confidence: 0.8,
          status: 'active',
        })
        .select()
        .single()

      if (guarantee) {
        // Create commitments from guarantee
        await createCommitmentsFromGuarantee(guarantee.id)
      }
    }
  }
}

/**
 * Set monitoring schedules
 */
async function setMonitoringSchedules(
  organizationId: string,
  protocolSpec: any
): Promise<void> {
  // This would set up CRON schedules for compliance checking
  // For now, the CRON job handles this automatically
}

/**
 * Set authority routing defaults
 */
async function setAuthorityRoutingDefaults(
  organizationId: string,
  protocolSpec: any
): Promise<void> {
  const supabase = await createClient()

  // Set default policies for protocol requirements
  // This would configure Policy Brain defaults
  // For now, placeholder
}
