/**
 * COMMITMENT OWNERSHIP ENGINE - Continuity Watcher
 * 
 * PHASE 3: Continuously evaluate commitments
 */

import { createClient } from '@/lib/supabase/server'
import { getCommitments, updateCommitmentStatus, markCommitmentViolated } from './commitment-model'
import { createOperationItem } from '@/lib/inbox/operation-item'
import { executePreemptiveStrategies } from '@/lib/collective/preemptive-strategies'
import { getActiveEarlyWarnings } from '@/lib/collective/early-warning'

/**
 * Evaluate all commitments for an organization
 */
export async function evaluateCommitments(organizationId: string): Promise<void> {
  const supabase = await createClient()

  // Get all active commitments
  const commitments = await getCommitments(organizationId, {
    status: undefined, // Get all statuses
  })

  const now = new Date()

  for (const commitment of commitments) {
    const expectedTime = commitment.expectedNextOccurrence.getTime()
    const toleranceMs = commitment.toleranceWindowHours * 60 * 60 * 1000
    const violationTime = expectedTime + toleranceMs

    // Check if violated
    if (now.getTime() > violationTime) {
      if (commitment.status !== 'violated') {
        await markCommitmentViolated(commitment.id)

        // Create operation item for violation
        const operationCategory: 'billing' | 'refund' | 'access' | 'vendor' | 'compliance' | 'account' | 'unknown' =
          commitment.category === 'contract' ? 'compliance' : commitment.category === 'support' ? 'access' : commitment.category === 'internal' ? 'unknown' : commitment.category
        await createOperationItem(organizationId, {
          source: 'executionos',
          category: operationCategory,
          summary: `Commitment violated: ${commitment.title}`,
          details: {
            commitment_id: commitment.id,
            expected_time: commitment.expectedNextOccurrence.toISOString(),
            violation_time: now.toISOString(),
          },
          priority: 'high',
        })

        // If linked to guarantee, degrade guarantee
        if (commitment.guaranteeLinked) {
          await supabase
            .from('guarantees')
            .update({ status: 'degraded' })
            .eq('id', commitment.guaranteeLinked)
        }

        // ATTESTATION: Notify webhook subscribers of commitment violation
        try {
          const { notifyAttestationEvent } = await import('@/lib/attestation/webhook-delivery')
          await notifyAttestationEvent(organizationId, 'commitment.violated', {
            commitmentId: commitment.id,
            commitmentTitle: commitment.title,
            expectedTime: commitment.expectedNextOccurrence.toISOString(),
            violationTime: now.toISOString(),
          })
        } catch (error) {
          console.warn('Failed to notify commitment violation:', error)
        }
      }
    }
    // Check if due soon (within tolerance window)
    else if (now.getTime() >= expectedTime && commitment.status === 'healthy') {
      await updateCommitmentStatus(commitment.id, 'due_soon')

      // Pre-emptively prepare environment
      await prepareForCommitment(commitment)
    }
    // Check if overdue (past expected but within tolerance)
    else if (now.getTime() > expectedTime && commitment.status === 'due_soon') {
      await updateCommitmentStatus(commitment.id, 'overdue')

      // Escalate priority
      await escalateCommitment(commitment)
    }
  }
}

/**
 * Prepare environment for upcoming commitment
 */
async function prepareForCommitment(commitment: any): Promise<void> {
  // Check for early warnings that match this commitment
  try {
    const warnings = await getActiveEarlyWarnings(commitment.organizationId)
    
    for (const warning of warnings) {
      if (warning.expectedTime.getTime() - Date.now() < 7 * 24 * 60 * 60 * 1000) {
        // Warning is within 7 days, execute preemptive strategies
        await executePreemptiveStrategies(commitment.organizationId, warning)
      }
    }
  } catch (error) {
    console.warn('Failed to prepare for commitment:', error)
  }
}

/**
 * Escalate commitment priority
 */
async function escalateCommitment(commitment: any): Promise<void> {
  const supabase = await createClient()

  // Create high-priority operation item
  await createOperationItem(commitment.organizationId, {
    source: 'executionos',
    category: commitment.category,
    summary: `Commitment overdue: ${commitment.title}`,
    details: {
      commitment_id: commitment.id,
      expected_time: commitment.expectedNextOccurrence.toISOString(),
      overdue_hours: Math.floor(
        (Date.now() - commitment.expectedNextOccurrence.getTime()) / (1000 * 60 * 60)
      ),
    },
    priority: 'critical',
  })
}

/**
 * Process all organizations' commitments
 */
export async function processAllCommitments(): Promise<void> {
  const supabase = await createClient()

  const { data: organizations } = await supabase
    .from('organizations')
    .select('id')
    .limit(100)

  for (const org of organizations || []) {
    try {
      await evaluateCommitments(org.id)
    } catch (error) {
      console.error(`Failed to evaluate commitments for org ${org.id}:`, error)
    }
  }
}
