/**
 * FINOPS ENTERPRISE SUITE - Deployment Proof Pack
 * 
 * PHASE 7: Generate deployment proof pack
 */

import { createClient } from '@/lib/supabase/server'

export interface DeploymentProofPack {
  id: string
  organizationId: string
  connectedVendorsCount: number
  policiesSetCount: number
  guaranteesEnabledCount: number
  firstInvoiceCapturedAt?: Date
  auditTrailLink: string
  proofJson: Record<string, any>
  createdAt: Date
}

/**
 * Generate deployment proof pack
 */
export async function generateDeploymentProofPack(
  organizationId: string
): Promise<DeploymentProofPack> {
  const supabase = await createClient()

  // Get connected vendors
  const { data: vendors } = await supabase
    .from('org_vendor_connections')
    .select('*')
    .eq('organization_id', organizationId)
    .eq('status', 'connected')

  // Get policies/routing rules
  const { data: policies } = await supabase
    .from('approval_routing_rules')
    .select('*')
    .eq('organization_id', organizationId)
    .eq('enabled', true)

  // Get enabled guarantees
  const { data: guarantees } = await supabase
    .from('guarantees')
    .select('*')
    .eq('organization_id', organizationId)
    .in('status', ['active', 'watching'])

  // Get first invoice capture
  const { data: firstInvoice } = await supabase
    .from('action_records')
    .select('performed_at, goals!inner(organization_id)')
    .eq('goals.organization_id', organizationId)
    .eq('action_type', 'download_invoice')
    .order('performed_at', { ascending: true })
    .limit(1)
    .single()

  // Generate audit trail link
  const auditTrailLink = `/org/${organizationId}/finops/audit`

  // Build proof JSON
  const proofJson = {
    deploymentType: 'finops',
    deployedAt: new Date().toISOString(),
    connectedVendors: vendors?.map(v => ({
      name: v.vendor_name,
      domain: v.domain,
      connectedAt: v.connected_at,
    })) || [],
    policies: policies?.map(p => ({
      type: p.rule_type,
      threshold: p.threshold_value,
      routeTo: p.route_to_role,
    })) || [],
    guarantees: guarantees?.map(g => ({
      type: g.type,
      description: g.description,
      scope: g.scope,
      status: g.status,
    })) || [],
    firstInvoiceCaptured: firstInvoice?.performed_at || null,
  }

  // Create or update proof pack
  const { data: existing } = await supabase
    .from('deployment_proof_packs')
    .select('id')
    .eq('organization_id', organizationId)
    .eq('deployment_type', 'finops')
    .single()

  const proofPackData = {
    organization_id: organizationId,
    connected_vendors_count: vendors?.length || 0,
    policies_set_count: policies?.length || 0,
    guarantees_enabled_count: guarantees?.length || 0,
    first_invoice_captured_at: firstInvoice?.performed_at || null,
    audit_trail_link: auditTrailLink,
    proof_json: proofJson,
  }

  let proofPackId: string

  if (existing) {
    const { data: updated } = await supabase
      .from('deployment_proof_packs')
      .update(proofPackData)
      .eq('id', existing.id)
      .select()
      .single()

    proofPackId = updated!.id
  } else {
    const { data: created } = await supabase
      .from('deployment_proof_packs')
      .insert(proofPackData)
      .select()
      .single()

    proofPackId = created!.id
  }

  return {
    id: proofPackId,
    organizationId,
    connectedVendorsCount: vendors?.length || 0,
    policiesSetCount: policies?.length || 0,
    guaranteesEnabledCount: guarantees?.length || 0,
    firstInvoiceCapturedAt: firstInvoice?.performed_at ? new Date(firstInvoice.performed_at) : undefined,
    auditTrailLink,
    proofJson,
    createdAt: new Date(),
  }
}

/**
 * Get deployment proof pack
 */
export async function getDeploymentProofPack(
  organizationId: string
): Promise<DeploymentProofPack | null> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('deployment_proof_packs')
    .select('*')
    .eq('organization_id', organizationId)
    .eq('deployment_type', 'finops')
    .single()

  if (error || !data) {
    return null
  }

  return {
    id: data.id,
    organizationId: data.organization_id,
    connectedVendorsCount: data.connected_vendors_count,
    policiesSetCount: data.policies_set_count,
    guaranteesEnabledCount: data.guarantees_enabled_count,
    firstInvoiceCapturedAt: data.first_invoice_captured_at ? new Date(data.first_invoice_captured_at) : undefined,
    auditTrailLink: data.audit_trail_link,
    proofJson: data.proof_json || {},
    createdAt: new Date(data.created_at),
  }
}
