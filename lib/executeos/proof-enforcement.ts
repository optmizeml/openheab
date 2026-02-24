/**
 * Proof Bundle Enforcement
 * 
 * Ensures all external actions produce proof bundles
 * Marks actions as incomplete if proof cannot be produced
 */

import { createClient } from '@/lib/supabase/server'
import { ConnectorProof } from '@/lib/connectors/types'

export interface ProofEnforcementResult {
  hasProof: boolean
  proofBundleId?: string
  incomplete: boolean
  verificationRequired: boolean
  error?: string
}

/**
 * Enforce proof bundle for action
 * 
 * MANDATORY: External actions must have proof bundle
 */
export async function enforceProofBundle(
  actionId: string,
  userId: string,
  proof?: ConnectorProof
): Promise<ProofEnforcementResult> {
  const supabase = await createClient()

  // Check if proof bundle exists
  const { data: existingBundle } = await supabase
    .from('proof_bundles')
    .select('*')
    .eq('id', actionId)
    .eq('user_id', userId)
    .single()

  if (existingBundle) {
    return {
      hasProof: true,
      proofBundleId: actionId,
      incomplete: false,
      verificationRequired: false,
    }
  }

  // If proof provided, try to create bundle
  if (proof) {
    try {
      // Validate proof has required fields
      if (!proof.timestamp || !proof.action || !proof.payload) {
        return {
          hasProof: false,
          incomplete: true,
          verificationRequired: true,
          error: 'Proof missing required fields',
        }
      }

      // Create proof bundle
      const bundle = {
        id: actionId,
        user_id: userId,
        bundle: {
          actionId,
          timestamp: proof.timestamp,
          action: proof.action,
          proof,
        },
        created_at: new Date().toISOString(),
      }

      const { error } = await supabase.from('proof_bundles').insert(bundle)

      if (error) {
        return {
          hasProof: false,
          incomplete: true,
          verificationRequired: true,
          error: `Failed to store proof: ${error.message}`,
        }
      }

      return {
        hasProof: true,
        proofBundleId: actionId,
        incomplete: false,
        verificationRequired: false,
      }
    } catch (error: any) {
      return {
        hasProof: false,
        incomplete: true,
        verificationRequired: true,
        error: error.message,
      }
    }
  }

  // No proof provided and no existing bundle
  return {
    hasProof: false,
    incomplete: true,
    verificationRequired: true,
    error: 'No proof bundle found. Action cannot be marked as complete.',
  }
}

/**
 * Mark action as incomplete if proof missing
 */
export async function markIncompleteIfNoProof(
  actionId: string,
  userId: string,
  runId: string
): Promise<void> {
  const supabase = await createClient()

  const enforcement = await enforceProofBundle(actionId, userId)

  if (enforcement.incomplete) {
    // Mark step as incomplete
    await supabase
      .from('execution_steps')
      .update({
        status: 'incomplete',
        error: enforcement.error || 'Proof bundle missing',
      })
      .eq('id', actionId)

    // Emit event for user notification
    await supabase.from('events').insert({
      run_id: runId,
      kind: 'action_incomplete',
      data: {
        actionId,
        reason: 'Proof bundle missing',
        verificationRequired: true,
      },
      created_at: new Date().toISOString(),
    })
  }
}

/**
 * Request user verification for incomplete action
 */
export async function requestVerification(
  actionId: string,
  userId: string,
  runId: string
): Promise<void> {
  const supabase = await createClient()

  // Create verification request
  await supabase.from('verification_requests').insert({
    id: `verify_${Date.now()}`,
    user_id: userId,
    action_id: actionId,
    run_id: runId,
    status: 'pending',
    created_at: new Date().toISOString(),
  })

  // Emit event
  await supabase.from('events').insert({
    run_id: runId,
    kind: 'verification_required',
    data: {
      actionId,
      message: 'Please verify this action was completed successfully.',
    },
    created_at: new Date().toISOString(),
  })
}
