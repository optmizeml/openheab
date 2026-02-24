/**
 * COMMITMENT OWNERSHIP ENGINE - Guarantee Fusion
 * 
 * PHASE 5: Guarantees become collections of commitments
 */

import { createClient } from '@/lib/supabase/server'
import { getCommitments } from './commitment-model'

/**
 * Update guarantee status based on commitments
 */
export async function updateGuaranteeFromCommitments(guaranteeId: string): Promise<void> {
  const supabase = await createClient()

  // Get guarantee to find organization
  const { data: guarantee } = await supabase
    .from('guarantees')
    .select('user_id')
    .eq('id', guaranteeId)
    .single()

  if (!guarantee) {
    return
  }

  // Get user's organization
  const { data: orgMember } = await supabase
    .from('organization_members')
    .select('organization_id')
    .eq('user_id', guarantee.user_id)
    .limit(1)
    .single()

  if (!orgMember) {
    return
  }

  // Get all commitments linked to this guarantee
  const commitments = await getCommitments(orgMember.organization_id, {})

  const linkedCommitments = commitments.filter(c => c.guaranteeLinked === guaranteeId)

  if (linkedCommitments.length === 0) {
    return
  }

  // Check if any commitment is violated
  const hasViolated = linkedCommitments.some(c => c.status === 'violated')
  const hasOverdue = linkedCommitments.some(c => c.status === 'overdue')

  // Determine guarantee status
  let newStatus: 'active' | 'watching' | 'degraded' | 'broken'
  
  if (hasViolated) {
    newStatus = 'broken'
  } else if (hasOverdue) {
    newStatus = 'degraded'
  } else {
    // Check if any are due soon
    const hasDueSoon = linkedCommitments.some(c => c.status === 'due_soon')
    newStatus = hasDueSoon ? 'watching' : 'active'
  }

  // Update guarantee
  await supabase
    .from('guarantees')
    .update({
      status: newStatus,
      last_maintained_at: new Date().toISOString(),
    })
    .eq('id', guaranteeId)
}

/**
 * Link commitment to guarantee
 */
export async function linkCommitmentToGuarantee(
  commitmentId: string,
  guaranteeId: string
): Promise<void> {
  const supabase = await createClient()

  await supabase
    .from('commitments')
    .update({ guarantee_linked: guaranteeId })
    .eq('id', commitmentId)
}

/**
 * Create commitments from guarantee
 */
export async function createCommitmentsFromGuarantee(guaranteeId: string): Promise<void> {
  const supabase = await createClient()

  const { data: guarantee } = await supabase
    .from('guarantees')
    .select('id, user_id, description, type, scope')
    .eq('id', guaranteeId)
    .single()

  if (!guarantee) {
    return
  }

  // Get user's organization
  const { data: orgMember } = await supabase
    .from('organization_members')
    .select('organization_id')
    .eq('user_id', guarantee.user_id)
    .limit(1)
    .single()

  if (!orgMember) {
    return
  }

  const organizationId = orgMember.organization_id

  // Parse guarantee scope to create commitments
  const scope = guarantee.scope as any

  if (scope?.vendors) {
    // Create commitment for each vendor
    for (const vendor of scope.vendors) {
      const { data: existing } = await supabase
        .from('commitments')
        .select('id')
        .eq('organization_id', organizationId)
        .eq('guarantee_linked', guaranteeId)
        .eq('domain', vendor)
        .single()

      if (!existing) {
        await supabase
          .from('commitments')
          .insert({
            organization_id: organizationId,
            title: `Guarantee commitment: ${guarantee.description}`,
            category: 'internal',
            expected_cadence: 'recurring',
            expected_next_occurrence: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
            tolerance_window_hours: 24,
            owner_type: 'system',
            source: 'manual',
            guarantee_linked: guaranteeId,
            domain: vendor,
            metadata: {
              guarantee_type: guarantee.type,
            },
          })
      }
    }
  }
}
