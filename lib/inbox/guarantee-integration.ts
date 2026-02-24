/**
 * OPERATIONS INBOX LAYER - Guarantee Integration
 * 
 * PHASE 6: Guarantees maintain "no unresolved items"
 */

import { createClient } from '@/lib/supabase/server'
import { getOrgGuarantees } from '@/lib/finops/org-guarantees'
import type { OperationItem } from './operation-item'

/**
 * Check guarantees for unresolved items and update status
 */
export async function checkGuaranteeCompliance(organizationId: string): Promise<void> {
  const supabase = await createClient()

  // Get all org guarantees
  const guarantees = await getOrgGuarantees(organizationId)

  for (const guarantee of guarantees) {
    // Find unresolved items for this guarantee's category
    const category = mapGuaranteeTypeToCategory(guarantee.type)

    const { data: unresolvedItems } = await supabase
      .from('operation_items')
      .select('id, status')
      .eq('organization_id', organizationId)
      .eq('category', category)
      .in('status', ['new', 'triaging', 'assigned', 'executing', 'waiting'])

    if (unresolvedItems && unresolvedItems.length > 0) {
      // Guarantee is degraded - has unresolved items
      if (guarantee.status === 'active' || guarantee.status === 'watching') {
        await supabase
          .from('guarantees')
          .update({
            status: 'degraded',
            updated_at: new Date().toISOString(),
          })
          .eq('id', guarantee.id)

        // Log maintenance action
        await supabase
          .from('guarantee_maintenance_log')
          .insert({
            guarantee_id: guarantee.id,
            action_type: 'status_changed',
            description: `Guarantee degraded: ${unresolvedItems.length} unresolved ${category} item(s)`,
            previous_status: guarantee.status,
            new_status: 'degraded',
          })
      }
    } else {
      // No unresolved items - guarantee can be active
      if (guarantee.status === 'degraded') {
        await supabase
          .from('guarantees')
          .update({
            status: 'active',
            updated_at: new Date().toISOString(),
          })
          .eq('id', guarantee.id)

        // Log maintenance action
        await supabase
          .from('guarantee_maintenance_log')
          .insert({
            guarantee_id: guarantee.id,
            action_type: 'status_changed',
            description: `Guarantee restored: all ${category} items resolved`,
            previous_status: 'degraded',
            new_status: 'active',
          })
      }
    }
  }
}

/**
 * When operation item is created, check if it affects guarantees
 */
export async function checkItemAffectsGuarantees(item: OperationItem): Promise<void> {
  const supabase = await createClient()

  // Find guarantees for this category
  const guaranteeType = mapCategoryToGuaranteeType(item.category)

  const { data: guarantees } = await supabase
    .from('guarantees')
    .select('id')
    .eq('organization_id', item.organizationId)
    .eq('type', guaranteeType)
    .in('status', ['active', 'watching'])

  if (guarantees && guarantees.length > 0) {
    // Link to first matching guarantee
    await supabase
      .from('operation_items')
      .update({ related_guarantee_id: guarantees[0].id })
      .eq('id', item.id)

    // Degrade guarantee
    await supabase
      .from('guarantees')
      .update({ status: 'degraded' })
      .eq('id', guarantees[0].id)
  }
}

/**
 * When operation item is resolved, check if guarantees can be restored
 */
export async function checkItemResolutionRestoresGuarantees(item: OperationItem): Promise<void> {
  if (!item.relatedGuaranteeId) {
    return
  }

  const supabase = await createClient()

  // Check if all items for this guarantee are resolved
  const { data: items } = await supabase
    .from('operation_items')
    .select('status')
    .eq('related_guarantee_id', item.relatedGuaranteeId)
    .neq('status', 'resolved')

  if (!items || items.length === 0) {
    // All items resolved - restore guarantee
    await supabase
      .from('guarantees')
      .update({ status: 'active' })
      .eq('id', item.relatedGuaranteeId)
  }
}

// Helper functions

function mapGuaranteeTypeToCategory(guaranteeType: string): string {
  const map: Record<string, string> = {
    invoice_collection: 'billing',
    refund_follow_up: 'refund',
    subscription_protection: 'vendor',
    account_security: 'access',
  }
  return map[guaranteeType] || 'unknown'
}

function mapCategoryToGuaranteeType(category: string): string {
  const map: Record<string, string> = {
    billing: 'invoice_collection',
    refund: 'refund_follow_up',
    vendor: 'subscription_protection',
    access: 'account_security',
  }
  return map[category] || 'custom'
}
