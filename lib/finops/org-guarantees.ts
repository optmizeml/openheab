/**
 * FINOPS ENTERPRISE SUITE - Org-Scoped Guarantees
 * 
 * PHASE 1: Create FinOps guarantee pack
 */

import { createClient } from '@/lib/supabase/server'
import { createGuarantee } from '@/lib/guarantee/guarantee-model'
import type { GuaranteeType } from '@/lib/guarantee/guarantee-model'

export interface FinOpsGuaranteeTemplate {
  name: string
  type: GuaranteeType
  description: string
  scopeTemplate: string
}

/**
 * Create default FinOps guarantees for an organization
 */
export async function createFinOpsGuarantees(
  organizationId: string,
  vendorDomains: string[]
): Promise<void> {
  const supabase = await createClient()

  // Get templates
  const { data: templates } = await supabase
    .from('finops_guarantee_templates')
    .select('*')

  if (!templates || templates.length === 0) {
    throw new Error('No FinOps guarantee templates found')
  }

  // Get org owner/admin user IDs
  const { data: orgMembers } = await supabase
    .from('organization_members')
    .select('user_id')
    .eq('organization_id', organizationId)
    .in('role', ['owner', 'admin'])
    .limit(1)

  if (!orgMembers || orgMembers.length === 0) {
    throw new Error('No org owner/admin found')
  }

  const userId = orgMembers[0].user_id
  const vendorsList = vendorDomains.length > 0 ? vendorDomains.join(', ') : 'all vendors'

  // Create guarantees from templates
  for (const template of templates) {
    const scope = template.scope_template.replace('{vendors}', vendorsList)

    await createGuarantee(userId, {
      type: template.type as GuaranteeType,
      description: template.description,
      scope,
      confidence: template.default_confidence || 0.8,
      metadata: {
        organizationId,
        templateName: template.name,
        vendorDomains,
      },
    })

    // Update guarantee to be org-scoped
    const { data: guarantee } = await supabase
      .from('guarantees')
      .select('id')
      .eq('user_id', userId)
      .eq('type', template.type)
      .eq('scope', scope)
      .order('created_at', { ascending: false })
      .limit(1)
      .single()

    if (guarantee) {
      await supabase
        .from('guarantees')
        .update({ organization_id: organizationId })
        .eq('id', guarantee.id)
    }
  }
}

/**
 * Get org-scoped guarantees
 */
export async function getOrgGuarantees(organizationId: string) {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('guarantees')
    .select('*')
    .eq('organization_id', organizationId)
    .order('created_at', { ascending: false })

  if (error) {
    throw new Error(`Failed to get org guarantees: ${error.message}`)
  }

  return data || []
}

/**
 * Map guarantee to existing responsibilities/monitors
 */
export async function mapGuaranteeToResponsibilities(
  guaranteeId: string,
  organizationId: string
): Promise<void> {
  const supabase = await createClient()

  // Get guarantee
  const { data: guarantee } = await supabase
    .from('guarantees')
    .select('*')
    .eq('id', guaranteeId)
    .single()

  if (!guarantee) {
    return
  }

  // Find matching responsibilities based on guarantee type
  let responsibilityQuery = supabase
    .from('responsibilities')
    .select('id')
    .eq('organization_id', organizationId)

  switch (guarantee.type) {
    case 'invoice_collection':
      // Find invoice-related responsibilities
      responsibilityQuery = responsibilityQuery.ilike('outcome', '%invoice%')
      break
    case 'subscription_protection':
      // Find subscription-related responsibilities
      responsibilityQuery = responsibilityQuery.ilike('outcome', '%subscription%')
      break
  }

  const { data: responsibilities } = await responsibilityQuery

  // Link responsibilities to guarantee via dependencies
  if (responsibilities && responsibilities.length > 0) {
    const { addDependency } = await import('@/lib/guarantee/dependency-graph')
    
    for (const responsibility of responsibilities) {
      await addDependency(guaranteeId, {
        type: 'responsibility',
        dependencyId: responsibility.id,
        required: false,
      })
    }
  }
}
