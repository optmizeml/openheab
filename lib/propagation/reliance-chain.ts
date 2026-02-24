/**
 * DEPENDENCY PROPAGATION LAYER - Downstream Propagation
 *
 * PHASE 3: When System A trusts ExecutionOS and sends data to System B.
 */

import { createClient } from '@/lib/supabase/server'

export interface RelianceChain {
  id: string
  rootAttestationId: string
  chainDepth: number
  upstreamVerificationProof: Record<string, unknown>
  inheritedConfidence: number
  downstreamSystem: string
  downstreamWorkflow?: string
  createdAt: Date
}

export interface CreateRelianceChainInput {
  rootAttestationId: string
  chainDepth?: number
  upstreamVerificationProof: Record<string, unknown>
  inheritedConfidence: number
  downstreamSystem: string
  downstreamWorkflow?: string
}

/**
 * Create a reliance chain entry (System B records that it received verified data from System A)
 */
export async function createRelianceChain(input: CreateRelianceChainInput): Promise<RelianceChain> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('reliance_chains')
    .insert({
      root_attestation_id: input.rootAttestationId,
      chain_depth: input.chainDepth ?? 1,
      upstream_verification_proof: input.upstreamVerificationProof,
      inherited_confidence: input.inheritedConfidence,
      downstream_system: input.downstreamSystem,
      downstream_workflow: input.downstreamWorkflow ?? null,
    })
    .select()
    .single()

  if (error) throw new Error(`Failed to create reliance chain: ${error.message}`)
  return mapToRelianceChain(data)
}

/**
 * Get reliance chain by id
 */
export async function getRelianceChain(chainId: string): Promise<RelianceChain | null> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('reliance_chains')
    .select('*')
    .eq('id', chainId)
    .single()

  if (error || !data) return null
  return mapToRelianceChain(data)
}

/**
 * Get all chains for an attestation (who has received this verified data)
 */
export async function getChainsForAttestation(
  rootAttestationId: string
): Promise<RelianceChain[]> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('reliance_chains')
    .select('*')
    .eq('root_attestation_id', rootAttestationId)
    .order('created_at', { ascending: false })

  if (error) return []
  return (data ?? []).map(mapToRelianceChain)
}

function mapToRelianceChain(row: any): RelianceChain {
  return {
    id: row.id,
    rootAttestationId: row.root_attestation_id,
    chainDepth: row.chain_depth,
    upstreamVerificationProof: (row.upstream_verification_proof as Record<string, unknown>) ?? {},
    inheritedConfidence: parseFloat(row.inherited_confidence),
    downstreamSystem: row.downstream_system,
    downstreamWorkflow: row.downstream_workflow ?? undefined,
    createdAt: new Date(row.created_at),
  }
}
