/**
 * COMMITMENT OWNERSHIP ENGINE - Trust State
 * 
 * PHASE 7: Track trust level based on commitment success
 */

import { createClient } from '@/lib/supabase/server'
import { getCommitments } from './commitment-model'

export type TrustLevel = 'observer' | 'assistant' | 'operator' | 'owner'

/**
 * Update trust state for organization
 */
export async function updateTrustState(organizationId: string): Promise<void> {
  const supabase = await createClient()

  // Get current trust state
  const { data: trustState } = await supabase
    .from('trust_states')
    .select('*')
    .eq('organization_id', organizationId)
    .single()

  // Get all commitments
  const commitments = await getCommitments(organizationId, {})

  // Calculate metrics
  const totalCommitments = commitments.length
  const fulfilledCommitments = commitments.filter(c => c.occurrenceCount > 0).length
  const violatedCommitments = commitments.filter(c => c.violationCount > 0).length

  const successRate = totalCommitments > 0
    ? (fulfilledCommitments / totalCommitments) * 100
    : 0

  // Determine new trust level
  const newTrustLevel = calculateTrustLevel(
    trustState?.trust_level || 'observer',
    successRate,
    totalCommitments,
    violatedCommitments,
    trustState?.days_at_current_level || 0
  )

  // Update or create trust state
  const updateData: any = {
    commitment_success_rate: successRate,
    total_commitments: totalCommitments,
    fulfilled_commitments: fulfilledCommitments,
    violated_commitments: violatedCommitments,
  }

  if (newTrustLevel !== trustState?.trust_level) {
    updateData.trust_level = newTrustLevel
    updateData.last_upgraded_at = new Date().toISOString()
    updateData.days_at_current_level = 0
    updateData.upgrade_criteria_met = {
      success_rate: successRate,
      total_commitments: totalCommitments,
      violated_commitments: violatedCommitments,
    }
  } else {
    updateData.days_at_current_level = (trustState?.days_at_current_level || 0) + 1
  }

  if (trustState) {
    await supabase
      .from('trust_states')
      .update(updateData)
      .eq('id', trustState.id)
  } else {
    await supabase
      .from('trust_states')
      .insert({
        organization_id: organizationId,
        ...updateData,
        trust_level: newTrustLevel,
      })
  }
}

/**
 * Calculate trust level based on metrics
 */
function calculateTrustLevel(
  currentLevel: TrustLevel,
  successRate: number,
  totalCommitments: number,
  violatedCommitments: number,
  daysAtCurrentLevel: number
): TrustLevel {
  // Upgrade criteria
  if (currentLevel === 'observer') {
    // Observer → Assistant: 10+ commitments, 80%+ success rate, 7+ days
    if (totalCommitments >= 10 && successRate >= 80 && daysAtCurrentLevel >= 7) {
      return 'assistant'
    }
  } else if (currentLevel === 'assistant') {
    // Assistant → Operator: 30+ commitments, 90%+ success rate, 30+ days, <5 violations
    if (totalCommitments >= 30 && successRate >= 90 && daysAtCurrentLevel >= 30 && violatedCommitments < 5) {
      return 'operator'
    }
  } else if (currentLevel === 'operator') {
    // Operator → Owner: 50+ commitments, 95%+ success rate, 90+ days, <3 violations
    if (totalCommitments >= 50 && successRate >= 95 && daysAtCurrentLevel >= 90 && violatedCommitments < 3) {
      return 'owner'
    }
  }

  // Downgrade criteria
  if (currentLevel === 'owner' && (successRate < 90 || violatedCommitments >= 5)) {
    return 'operator'
  }
  if (currentLevel === 'operator' && (successRate < 80 || violatedCommitments >= 10)) {
    return 'assistant'
  }
  if (currentLevel === 'assistant' && (successRate < 70 || violatedCommitments >= 15)) {
    return 'observer'
  }

  return currentLevel
}

/**
 * Get trust state for organization
 */
export async function getTrustState(organizationId: string): Promise<{
  trustLevel: TrustLevel
  successRate: number
  totalCommitments: number
  fulfilledCommitments: number
  violatedCommitments: number
  daysAtCurrentLevel: number
} | null> {
  const supabase = await createClient()

  const { data } = await supabase
    .from('trust_states')
    .select('*')
    .eq('organization_id', organizationId)
    .single()

  if (!data) {
    return null
  }

  return {
    trustLevel: data.trust_level,
    successRate: parseFloat(data.commitment_success_rate),
    totalCommitments: data.total_commitments,
    fulfilledCommitments: data.fulfilled_commitments,
    violatedCommitments: data.violated_commitments,
    daysAtCurrentLevel: data.days_at_current_level,
  }
}
