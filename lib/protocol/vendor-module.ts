/**
 * PROTOCOL / STANDARDIZATION ENGINE - Vendor Module System
 * 
 * PHASE 4: Executable assurance packaging for vendors
 */

import { createClient } from '@/lib/supabase/server'
import { createVendorFingerprint } from '@/lib/collective/global-signal'

export type VendorModuleCategory = 'billing' | 'support' | 'subscription' | 'compliance' | 'other'
export type ReliabilityTier = 'stable' | 'moderate' | 'unstable'

export interface VendorModule {
  id: string
  domainFingerprint: string
  moduleCategory: VendorModuleCategory
  supportedProtocols: string[]
  playbooks: Array<{
    name: string
    description: string
    steps: string[]
  }>
  commitmentsTemplates: Array<{
    title: string
    category: string
    cadence: string
    toleranceWindowHours: number
  }>
  followupTemplates: Array<{
    type: string
    description: string
    trigger: string
  }>
  verificationTemplates: Array<{
    type: string
    description: string
    strategy: string
  }>
  reliabilityTierRequirement?: ReliabilityTier
  isVerified: boolean
  verifiedAt?: Date
}

/**
 * Get vendor module by domain fingerprint
 */
export async function getVendorModule(domain: string): Promise<VendorModule | null> {
  const supabase = await createClient()
  const fingerprint = createVendorFingerprint(domain)

  const { data, error } = await supabase
    .from('vendor_modules')
    .select('*')
    .eq('domain_fingerprint', fingerprint)
    .single()

  if (error) {
    if (error.code === 'PGRST116') {
      return null
    }
    throw new Error(`Failed to get vendor module: ${error.message}`)
  }

  return mapToVendorModule(data)
}

/**
 * Create or update vendor module
 */
export async function upsertVendorModule(
  domain: string,
  module: {
    moduleCategory: VendorModuleCategory
    supportedProtocols?: string[]
    playbooks?: Array<{
      name: string
      description: string
      steps: string[]
    }>
    commitmentsTemplates?: Array<{
      title: string
      category: string
      cadence: string
      toleranceWindowHours: number
    }>
    followupTemplates?: Array<{
      type: string
      description: string
      trigger: string
    }>
    verificationTemplates?: Array<{
      type: string
      description: string
      strategy: string
    }>
    reliabilityTierRequirement?: ReliabilityTier
  }
): Promise<VendorModule> {
  const supabase = await createClient()
  const fingerprint = createVendorFingerprint(domain)

  const { data: existing } = await supabase
    .from('vendor_modules')
    .select('id')
    .eq('domain_fingerprint', fingerprint)
    .single()

  const moduleData = {
    domain_fingerprint: fingerprint,
    module_category: module.moduleCategory,
    supported_protocols: module.supportedProtocols || [],
    playbooks: module.playbooks || [],
    commitments_templates: module.commitmentsTemplates || [],
    followup_templates: module.followupTemplates || [],
    verification_templates: module.verificationTemplates || [],
    reliability_tier_requirement: module.reliabilityTierRequirement,
  }

  if (existing) {
    const { data } = await supabase
      .from('vendor_modules')
      .update(moduleData)
      .eq('id', existing.id)
      .select()
      .single()

    return mapToVendorModule(data!)
  } else {
    const { data } = await supabase
      .from('vendor_modules')
      .insert(moduleData)
      .select()
      .single()

    return mapToVendorModule(data!)
  }
}

/**
 * Apply vendor module to organization
 */
export async function applyVendorModule(
  organizationId: string,
  domain: string
): Promise<void> {
  const vendorModule = await getVendorModule(domain)
  if (!vendorModule || !vendorModule.isVerified) {
    return
  }

  const supabase = await createClient()

  // Create commitments from templates
  for (const template of vendorModule.commitmentsTemplates) {
    const { data: existing } = await supabase
      .from('commitments')
      .select('id')
      .eq('organization_id', organizationId)
      .eq('domain', domain)
      .eq('title', template.title)
      .single()

    if (!existing) {
      await supabase
        .from('commitments')
        .insert({
          organization_id: organizationId,
          title: template.title,
          category: template.category,
          expected_cadence: template.cadence,
          expected_next_occurrence: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
          tolerance_window_hours: template.toleranceWindowHours,
          owner_type: 'vendor',
          source: 'pattern',
          domain,
          metadata: {
            vendor_module_id: vendorModule.id,
            template_name: template.title,
          },
        })
    }
  }
}

// Helper functions

function mapToVendorModule(row: any): VendorModule {
  return {
    id: row.id,
    domainFingerprint: row.domain_fingerprint,
    moduleCategory: row.module_category,
    supportedProtocols: row.supported_protocols || [],
    playbooks: row.playbooks || [],
    commitmentsTemplates: row.commitments_templates || [],
    followupTemplates: row.followup_templates || [],
    verificationTemplates: row.verification_templates || [],
    reliabilityTierRequirement: row.reliability_tier_requirement,
    isVerified: row.is_verified,
    verifiedAt: row.verified_at ? new Date(row.verified_at) : undefined,
  }
}
