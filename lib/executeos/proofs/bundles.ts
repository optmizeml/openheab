/**
 * Execution Proof Bundles
 * 
 * Generates and stores proof bundles for all external actions.
 * Ensures "never claim something executed without proof".
 */

import { createClient } from '@/lib/supabase/server'

export interface ProofBundle {
  id?: string
  runId?: string
  identityId: string
  provider: string
  action: string
  proof: {
    id?: string // External ID (email ID, calendar event ID, etc.)
    screenshot?: string // Base64 or URL
    link?: string // Link to external resource
    receipt?: any // Receipt/confirmation data
    metadata?: Record<string, any>
    timestamp: string
  }
  createdAt?: string
}

/**
 * Store execution proof
 */
export async function storeExecutionProof(
  identityId: string,
  provider: string,
  action: string,
  proof: ProofBundle['proof'],
  options?: {
    runId?: string
  }
): Promise<{ success: boolean; proofId?: string; error?: string }> {
  const supabase = await createClient()

  const { data: proofRecord, error } = await supabase
    .from('execution_proofs')
    .insert({
      run_id: options?.runId || null,
      identity_id: identityId,
      provider,
      action,
      proof_json: proof,
    })
    .select()
    .single()

  if (error) {
    console.error('[ProofBundles] Error storing proof:', error)
    return { success: false, error: error.message }
  }

  return { success: true, proofId: proofRecord.id }
}

/**
 * Get execution proofs for a run
 */
export async function getRunProofs(runId: string): Promise<ProofBundle[]> {
  const supabase = await createClient()

  const { data: proofs, error } = await supabase
    .from('execution_proofs')
    .select('*')
    .eq('run_id', runId)
    .order('created_at', { ascending: false })

  if (error) {
    console.error('[ProofBundles] Error fetching proofs:', error)
    return []
  }

  return (proofs || []).map((p) => ({
    id: p.id,
    runId: p.run_id,
    identityId: p.identity_id,
    provider: p.provider,
    action: p.action,
    proof: p.proof_json,
    createdAt: p.created_at,
  }))
}

/**
 * Get execution proofs for an identity
 */
export async function getIdentityProofs(
  identityId: string,
  options?: {
    provider?: string
    limit?: number
  }
): Promise<ProofBundle[]> {
  const supabase = await createClient()

  let query = supabase
    .from('execution_proofs')
    .select('*')
    .eq('identity_id', identityId)
    .order('created_at', { ascending: false })

  if (options?.provider) {
    query = query.eq('provider', options.provider)
  }

  if (options?.limit) {
    query = query.limit(options.limit)
  }

  const { data: proofs, error } = await query

  if (error) {
    console.error('[ProofBundles] Error fetching proofs:', error)
    return []
  }

  return (proofs || []).map((p) => ({
    id: p.id,
    runId: p.run_id,
    identityId: p.identity_id,
    provider: p.provider,
    action: p.action,
    proof: p.proof_json,
    createdAt: p.created_at,
  }))
}

/**
 * Generate proof bundle from execution result
 */
export function generateProofBundle(
  provider: string,
  action: string,
  result: {
    id?: string
    screenshot?: string
    link?: string
    receipt?: any
    metadata?: Record<string, any>
  }
): ProofBundle['proof'] {
  return {
    id: result.id,
    screenshot: result.screenshot,
    link: result.link,
    receipt: result.receipt,
    metadata: result.metadata || {},
    timestamp: new Date().toISOString(),
  }
}
