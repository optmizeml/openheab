/**
 * GUARANTEE SYSTEM - Maintenance Engine
 * 
 * PHASE 3: Continuously monitor and repair guarantees
 */

import { createClient } from '@/lib/supabase/server'
import type { Guarantee, GuaranteeStatus } from './guarantee-model'
import { updateGuaranteeStatus, updateGuaranteeConfidence } from './guarantee-model'
import { checkDependencies } from './dependency-graph'

export type MaintenanceAction = 'detected_threat' | 'repaired' | 'spawned_responsibility' | 'escalated' | 'status_changed'

/**
 * Maintain a single guarantee.
 * When supabase is provided (e.g. from cron with service role), it is used; otherwise createClient() is used.
 */
export async function maintainGuarantee(
  guaranteeId: string,
  supabase?: Awaited<ReturnType<typeof createClient>>
): Promise<void> {
  const client = supabase ?? (await createClient())

  // Get guarantee
  const { data: guarantee } = await client
    .from('guarantees')
    .select('*')
    .eq('id', guaranteeId)
    .single()

  if (!guarantee) {
    return
  }

  const mapped = mapToGuarantee(guarantee)

  // Check if maintenance is due
  if (new Date(mapped.nextCheckAt) > new Date()) {
    return // Not time yet
  }

  // PHASE 7: Check dependencies first
  const dependencyHealth = await checkDependencies(guaranteeId)
  
  if (dependencyHealth.overallStatus === 'broken') {
    await updateGuaranteeStatus(guaranteeId, 'broken')
    await logMaintenanceAction(guaranteeId, {
      actionType: 'status_changed',
      description: 'Guarantee broken due to dependency failure',
      previousStatus: mapped.status,
      newStatus: 'broken',
    })

    // ATTESTATION: Notify webhook subscribers of guarantee degraded
    try {
      const { data: orgMember } = await client
        .from('organization_members')
        .select('organization_id')
        .eq('user_id', mapped.userId)
        .limit(1)
        .single()

      if (orgMember) {
        const { notifyAttestationEvent } = await import('@/lib/attestation/webhook-delivery')
        await notifyAttestationEvent(orgMember.organization_id, 'guarantee.degraded', {
          guaranteeId,
          guaranteeType: mapped.type,
          reason: 'dependency_failure',
        })
      }
    } catch (error) {
      console.warn('Failed to notify guarantee degraded:', error)
    }
    return
  }

  if (dependencyHealth.overallStatus === 'weak') {
    await updateGuaranteeStatus(guaranteeId, 'degraded')
    await logMaintenanceAction(guaranteeId, {
      actionType: 'status_changed',
      description: 'Guarantee degraded due to weak dependencies',
      previousStatus: mapped.status,
      newStatus: 'degraded',
    })

    // ATTESTATION: Notify webhook subscribers of guarantee degraded
    try {
      const { data: orgMember } = await client
        .from('organization_members')
        .select('organization_id')
        .eq('user_id', mapped.userId)
        .limit(1)
        .single()

      if (orgMember) {
        const { notifyAttestationEvent } = await import('@/lib/attestation/webhook-delivery')
        await notifyAttestationEvent(orgMember.organization_id, 'guarantee.degraded', {
          guaranteeId,
          guaranteeType: mapped.type,
          reason: 'weak_dependencies',
        })
      }
    } catch (error) {
      console.warn('Failed to notify guarantee degraded:', error)
    }
  }

  // Detect threats based on guarantee type
  const threats = await detectThreats(mapped)

  if (threats.length > 0) {
    await logMaintenanceAction(guaranteeId, {
      actionType: 'detected_threat',
      description: `Detected ${threats.length} threat(s): ${threats.map(t => t.description).join(', ')}`,
    })

    // Attempt automatic repair
    const repairResult = await attemptRepair(mapped, threats)

    if (repairResult.success) {
      await logMaintenanceAction(guaranteeId, {
        actionType: 'repaired',
        description: repairResult.description,
        goalId: repairResult.goalId,
      })

      // Update status back to active if it was degraded
      if (mapped.status === 'degraded') {
        await updateGuaranteeStatus(guaranteeId, 'active')
        await logMaintenanceAction(guaranteeId, {
          actionType: 'status_changed',
          description: 'Guarantee restored to active after repair',
          previousStatus: 'degraded',
          newStatus: 'active',
        })

        // ATTESTATION: Issue attestation for guarantee restored
        try {
          const { data: orgMember } = await client
            .from('organization_members')
            .select('organization_id')
            .eq('user_id', mapped.userId)
            .limit(1)
            .single()

          if (orgMember) {
            const { issueAttestationForGuarantee } = await import('@/lib/attestation/attestation-lifecycle')
            await issueAttestationForGuarantee(orgMember.organization_id, guaranteeId, mapped.type)

            // Notify webhook subscribers
            const { notifyAttestationEvent } = await import('@/lib/attestation/webhook-delivery')
            await notifyAttestationEvent(orgMember.organization_id, 'guarantee.restored', {
              guaranteeId,
              guaranteeType: mapped.type,
            })
          }
        } catch (error) {
          console.warn('Failed to issue attestation for guarantee restored:', error)
        }
      }

      // Increase confidence slightly
      await updateGuaranteeConfidence(guaranteeId, Math.min(mapped.confidence + 0.05, 1.0))
    } else {
      // Spawn responsibility if repair failed
      const responsibilityId = await spawnResponsibility(mapped, threats)

      if (responsibilityId) {
        await logMaintenanceAction(guaranteeId, {
          actionType: 'spawned_responsibility',
          description: `Created responsibility to handle threat: ${threats[0].description}`,
          responsibilityId,
        })
      } else {
        // Escalate if cannot spawn responsibility
        await updateGuaranteeStatus(guaranteeId, 'degraded')
        await logMaintenanceAction(guaranteeId, {
          actionType: 'escalated',
          description: 'Cannot automatically repair - requires attention',
        })
      }
    }
  } else {
    // No threats - guarantee is healthy
    if (mapped.status !== 'active') {
      const previousStatus = mapped.status
      await updateGuaranteeStatus(guaranteeId, 'active')
      await logMaintenanceAction(guaranteeId, {
        actionType: 'status_changed',
        description: 'Guarantee restored to active - no threats detected',
        previousStatus,
        newStatus: 'active',
      })

      // ATTESTATION: Issue attestation for guarantee restored
      try {
        const { data: orgMember } = await client
          .from('organization_members')
          .select('organization_id')
          .eq('user_id', mapped.userId)
          .limit(1)
          .single()

        if (orgMember) {
          const { issueAttestationForGuarantee } = await import('@/lib/attestation/attestation-lifecycle')
          await issueAttestationForGuarantee(orgMember.organization_id, guaranteeId, mapped.type)
        }
      } catch (error) {
        console.warn('Failed to issue attestation for guarantee restored:', error)
      }
    } else {
      // Guarantee is already active and healthy - issue periodic attestation
      // Only issue if last maintenance was successful and no issues
      try {
        const { data: orgMember } = await client
          .from('organization_members')
          .select('organization_id')
          .eq('user_id', mapped.userId)
          .limit(1)
          .single()

        if (orgMember) {
          // Check if attestation already issued recently (within 7 days)
          const { data: recentAttestation } = await client
            .from('attestations')
            .select('id')
            .eq('organization_id', orgMember.organization_id)
            .eq('subject_type', 'guarantee')
            .eq('subject_reference', guaranteeId)
            .gte('issued_at', new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString())
            .is('revoked_at', null)
            .limit(1)
            .single()

          if (!recentAttestation) {
            const { issueAttestationForGuarantee } = await import('@/lib/attestation/attestation-lifecycle')
            await issueAttestationForGuarantee(orgMember.organization_id, guaranteeId, mapped.type)
          }
        }
      } catch (error) {
        console.warn('Failed to issue periodic attestation for guarantee:', error)
      }
    }
  }

  // Notify if guarantee degraded
  if (mapped.status === 'degraded' && dependencyHealth.overallStatus !== 'weak') {
    try {
      const { data: orgMember } = await client
        .from('organization_members')
        .select('organization_id')
        .eq('user_id', mapped.userId)
        .limit(1)
        .single()

      if (orgMember) {
        const { notifyAttestationEvent } = await import('@/lib/attestation/webhook-delivery')
        await notifyAttestationEvent(orgMember.organization_id, 'guarantee.degraded', {
          guaranteeId,
          guaranteeType: mapped.type,
        })
      }
    } catch (error) {
      console.warn('Failed to notify guarantee degraded:', error)
    }
  }

  // Update next check time (check more frequently if degraded)
  const checkInterval = mapped.status === 'degraded' ? 6 * 60 * 60 * 1000 : // 6 hours
                        mapped.status === 'watching' ? 12 * 60 * 60 * 1000 : // 12 hours
                        24 * 60 * 60 * 1000 // 24 hours

  await client
    .from('guarantees')
    .update({
      last_maintained_at: new Date().toISOString(),
      next_check_at: new Date(Date.now() + checkInterval).toISOString(),
    })
    .eq('id', guaranteeId)
}

/**
 * Detect threats to a guarantee
 */
async function detectThreats(guarantee: Guarantee): Promise<Array<{ type: string; description: string }>> {
  const threats: Array<{ type: string; description: string }> = []
  const supabase = await createClient()

  switch (guarantee.type) {
    case 'subscription_protection':
    case 'trial_management':
      // Check for active trials or subscriptions that might convert
      const { data: trials } = await supabase
        .from('obligation_candidates')
        .select('id, description')
        .eq('user_id', guarantee.userId)
        .eq('type', 'trial_ending')
        .eq('actionability_status', 'pending')
        .limit(5)

      if (trials && trials.length > 0) {
        threats.push({
          type: 'trial_ending',
          description: `${trials.length} trial(s) ending soon`,
        })
      }
      break

    case 'invoice_collection':
      // Check for available invoices
      const { data: invoices } = await supabase
        .from('obligation_candidates')
        .select('id, description')
        .eq('user_id', guarantee.userId)
        .eq('type', 'invoice_available')
        .eq('actionability_status', 'pending')
        .limit(5)

      if (invoices && invoices.length > 0) {
        threats.push({
          type: 'invoice_available',
          description: `${invoices.length} invoice(s) available for collection`,
        })
      }
      break

    case 'refund_follow_up':
      // Check for pending refunds
      const { data: refunds } = await supabase
        .from('unfinished_outcomes')
        .select('id, description')
        .eq('user_id', guarantee.userId)
        .eq('outcome_type', 'refund_promised')
        .is('resolved_at', null)
        .limit(5)

      if (refunds && refunds.length > 0) {
        threats.push({
          type: 'refund_pending',
          description: `${refunds.length} refund(s) pending follow-up`,
        })
      }
      break

    case 'price_monitoring':
      // Check for price increases
      const { data: priceChanges } = await supabase
        .from('obligation_candidates')
        .select('id, description')
        .eq('user_id', guarantee.userId)
        .eq('type', 'price_increase')
        .eq('actionability_status', 'pending')
        .limit(5)

      if (priceChanges && priceChanges.length > 0) {
        threats.push({
          type: 'price_increase',
          description: `${priceChanges.length} price increase(s) detected`,
        })
      }
      break
  }

  return threats
}

/**
 * Attempt automatic repair
 */
async function attemptRepair(
  guarantee: Guarantee,
  threats: Array<{ type: string; description: string }>
): Promise<{ success: boolean; description: string; goalId?: string }> {
  // For now, attempt to execute via initiative engine
  // This would integrate with silent execution
  const supabase = await createClient()

  // Find matching obligation candidates
  const threatType = threats[0].type
  const candidateTypeMap: Record<string, string> = {
    trial_ending: 'trial_ending',
    invoice_available: 'invoice_available',
    refund_pending: 'refund_pending',
    price_increase: 'price_increase',
  }

  const candidateType = candidateTypeMap[threatType]
  if (!candidateType) {
    return { success: false, description: 'Unknown threat type' }
  }

  // Get safe_auto candidates for this type
  const { data: candidates } = await supabase
    .from('obligation_candidates')
    .select('id')
    .eq('user_id', guarantee.userId)
    .eq('type', candidateType)
    .eq('actionability_status', 'safe_auto')
    .limit(1)
    .single()

  if (candidates) {
    // Execute silently via initiative engine
    try {
      const { executeSilently } = await import('@/lib/initiative/silent-execution')
      const result = await executeSilently(guarantee.userId, candidates.id)

      if (result.success) {
        return {
          success: true,
          description: `Automatically handled: ${threats[0].description}`,
          goalId: result.goalId,
        }
      }
    } catch (error) {
      console.warn('Failed to execute repair:', error)
    }
  }

  return { success: false, description: 'Cannot automatically repair' }
}

/**
 * Spawn a responsibility to handle threat
 */
async function spawnResponsibility(
  guarantee: Guarantee,
  threats: Array<{ type: string; description: string }>
): Promise<string | null> {
  // This would create a responsibility/goal to handle the threat
  // For now, return null - would integrate with goal creation
  return null
}

/**
 * Log a maintenance action
 */
async function logMaintenanceAction(
  guaranteeId: string,
  action: {
    actionType: MaintenanceAction
    description: string
    previousStatus?: GuaranteeStatus
    newStatus?: GuaranteeStatus
    responsibilityId?: string
    goalId?: string
  }
): Promise<void> {
  const supabase = await createClient()

  await supabase
    .from('guarantee_maintenance_log')
    .insert({
      guarantee_id: guaranteeId,
      action_type: action.actionType,
      description: action.description,
      previous_status: action.previousStatus,
      new_status: action.newStatus,
      responsibility_id: action.responsibilityId,
      goal_id: action.goalId,
    })
}

/**
 * Maintain all guarantees for a user.
 * When supabase is provided (e.g. cron with service role), it is used and passed to maintainGuarantee; otherwise createClient() is used.
 */
export async function maintainAllGuarantees(
  userId: string,
  supabase?: Awaited<ReturnType<typeof createClient>>
): Promise<void> {
  const client = supabase ?? (await createClient())

  const { data: guarantees } = await client
    .from('guarantees')
    .select('id')
    .eq('user_id', userId)
    .in('status', ['active', 'watching', 'degraded'])
    .lte('next_check_at', new Date().toISOString())

  if (!guarantees || guarantees.length === 0) {
    return
  }

  // Maintain in parallel (but limit concurrency)
  for (const guarantee of guarantees) {
    await maintainGuarantee(guarantee.id, client).catch((error) => {
      console.error(`Failed to maintain guarantee ${guarantee.id}:`, error)
    })
  }
}

// Helper functions

function mapToGuarantee(row: any): Guarantee {
  return {
    id: row.id,
    userId: row.user_id,
    type: row.type,
    description: row.description,
    scope: row.scope,
    confidence: parseFloat(row.confidence),
    status: row.status,
    lastMaintainedAt: new Date(row.last_maintained_at),
    nextCheckAt: new Date(row.next_check_at),
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
    metadata: row.metadata || {},
  }
}
