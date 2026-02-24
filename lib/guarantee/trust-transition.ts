/**
 * GUARANTEE SYSTEM - Trust Transition
 * 
 * PHASE 6: Suggest stronger guarantees after repeated success
 */

import { createClient } from '@/lib/supabase/server'
import { getUserGuarantees } from './guarantee-model'
import { createGuarantee } from './guarantee-model'
import type { GuaranteeType } from './guarantee-model'

/**
 * Check if user is ready for stronger guarantees
 */
export async function checkTrustTransition(userId: string): Promise<void> {
  const supabase = await createClient()
  const guarantees = await getUserGuarantees(userId)

  // Check for guarantees with high confidence and consistent success
  for (const guarantee of guarantees) {
    if (guarantee.confidence >= 0.8 && guarantee.status === 'active') {
      // Check maintenance log for success rate
      const { data: maintenanceLog } = await supabase
        .from('guarantee_maintenance_log')
        .select('action_type')
        .eq('guarantee_id', guarantee.id)
        .order('occurred_at', { ascending: false })
        .limit(20)

      if (!maintenanceLog || maintenanceLog.length < 10) {
        continue // Not enough history
      }

      const repairCount = maintenanceLog.filter(log => log.action_type === 'repaired').length
      const successRate = repairCount / maintenanceLog.length

      // If success rate is high (>80%), suggest stronger guarantee
      if (successRate >= 0.8) {
        const strongerGuarantee = suggestStrongerGuarantee(guarantee)

        if (strongerGuarantee) {
          await suggestGuaranteeUpgrade(userId, guarantee.id, strongerGuarantee)
        }
      }
    }
  }
}

/**
 * Suggest a stronger version of a guarantee
 */
function suggestStrongerGuarantee(guarantee: {
  type: GuaranteeType
  scope: string
}): { type: GuaranteeType; description: string; scope: string } | null {
  // Map to stronger versions
  const upgrades: Record<string, { type: GuaranteeType; description: string; scope: string }> = {
    trial_management: {
      type: 'subscription_protection',
      description: 'Complete subscription protection',
      scope: guarantee.scope,
    },
    invoice_collection: {
      type: 'invoice_collection',
      description: 'Automated invoice collection and organization',
      scope: guarantee.scope,
    },
    refund_follow_up: {
      type: 'refund_follow_up',
      description: 'Automated refund tracking and follow-up',
      scope: guarantee.scope,
    },
  }

  return upgrades[guarantee.type] || null
}

/**
 * Suggest guarantee upgrade to user
 */
async function suggestGuaranteeUpgrade(
  userId: string,
  currentGuaranteeId: string,
  upgrade: { type: GuaranteeType; description: string; scope: string }
): Promise<void> {
  const supabase = await createClient()

  // Check if suggestion already exists
  const { data: existing } = await supabase
    .from('guarantee_suggestions')
    .select('id')
    .eq('user_id', userId)
    .eq('type', upgrade.type)
    .eq('status', 'pending')
    .single()

  if (existing) {
    return // Already suggested
  }

  await supabase
    .from('guarantee_suggestions')
    .insert({
      user_id: userId,
      type: upgrade.type,
      description: upgrade.description,
      scope: upgrade.scope,
      reason: 'Your current guarantee has been consistently successful. Consider upgrading to stronger protection.',
      confidence: 0.9,
      source: 'repeated_actions',
      metadata: { current_guarantee_id: currentGuaranteeId },
    })
}

/**
 * Accept guarantee upgrade (creates new stronger guarantee)
 */
export async function acceptGuaranteeUpgrade(
  userId: string,
  currentGuaranteeId: string,
  upgradeType: GuaranteeType
): Promise<void> {
  const supabase = await createClient()

  // Get current guarantee
  const { data: current } = await supabase
    .from('guarantees')
    .select('*')
    .eq('id', currentGuaranteeId)
    .eq('user_id', userId)
    .single()

  if (!current) {
    throw new Error('Current guarantee not found')
  }

  // Create stronger guarantee
  const upgrade = suggestStrongerGuarantee({
    type: current.type as GuaranteeType,
    scope: current.scope,
  })

  if (!upgrade) {
    throw new Error('No upgrade available for this guarantee')
  }

  await createGuarantee(userId, {
    type: upgrade.type,
    description: upgrade.description,
    scope: upgrade.scope,
    confidence: 0.9, // High confidence for upgrades
    metadata: {
      upgraded_from: currentGuaranteeId,
      upgrade_type: 'trust_transition',
    },
  })

  // Mark current guarantee as watching (still active but less critical)
  await supabase
    .from('guarantees')
    .update({
      status: 'watching',
    })
    .eq('id', currentGuaranteeId)
}
