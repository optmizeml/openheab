/**
 * COMMITMENT OWNERSHIP ENGINE - Commitment Model
 * 
 * PHASE 1: Core Commitment entity
 */

import { createClient } from '@/lib/supabase/server'

export type CommitmentCategory = 'billing' | 'support' | 'contract' | 'compliance' | 'vendor' | 'internal'
export type ExpectedCadence = 'once' | 'recurring' | 'conditional'
export type OwnerType = 'system' | 'vendor' | 'human'
export type CommitmentSource = 'email' | 'portal' | 'manual' | 'inferred' | 'pattern'
export type CommitmentStatus = 'healthy' | 'due_soon' | 'overdue' | 'violated'

export interface Commitment {
  id: string
  organizationId: string
  title: string
  category: CommitmentCategory
  expectedCadence: ExpectedCadence
  expectedNextOccurrence: Date
  toleranceWindowHours: number
  ownerType: OwnerType
  source: CommitmentSource
  status: CommitmentStatus
  guaranteeLinked?: string
  createdFromPattern?: string
  domain?: string
  metadata: Record<string, any>
  lastOccurrenceAt?: Date
  occurrenceCount: number
  violationCount: number
  createdAt: Date
  updatedAt: Date
}

/**
 * Create a new commitment
 */
export async function createCommitment(
  organizationId: string,
  commitment: {
    title: string
    category: CommitmentCategory
    expectedCadence: ExpectedCadence
    expectedNextOccurrence: Date
    toleranceWindowHours?: number
    ownerType: OwnerType
    source: CommitmentSource
    guaranteeLinked?: string
    createdFromPattern?: string
    domain?: string
    metadata?: Record<string, any>
  }
): Promise<Commitment> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('commitments')
    .insert({
      organization_id: organizationId,
      title: commitment.title,
      category: commitment.category,
      expected_cadence: commitment.expectedCadence,
      expected_next_occurrence: commitment.expectedNextOccurrence.toISOString(),
      tolerance_window_hours: commitment.toleranceWindowHours || 24,
      owner_type: commitment.ownerType,
      source: commitment.source,
      guarantee_linked: commitment.guaranteeLinked,
      created_from_pattern: commitment.createdFromPattern,
      domain: commitment.domain,
      metadata: commitment.metadata || {},
      status: 'healthy',
    })
    .select()
    .single()

  if (error) {
    throw new Error(`Failed to create commitment: ${error.message}`)
  }

  return mapToCommitment(data)
}

/**
 * Get commitments for an organization
 */
export async function getCommitments(
  organizationId: string,
  filters?: {
    status?: CommitmentStatus
    category?: CommitmentCategory
    ownerType?: OwnerType
  }
): Promise<Commitment[]> {
  const supabase = await createClient()

  let query = supabase
    .from('commitments')
    .select('*')
    .eq('organization_id', organizationId)
    .order('expected_next_occurrence', { ascending: true })

  if (filters?.status) {
    query = query.eq('status', filters.status)
  }
  if (filters?.category) {
    query = query.eq('category', filters.category)
  }
  if (filters?.ownerType) {
    query = query.eq('owner_type', filters.ownerType)
  }

  const { data, error } = await query

  if (error) {
    throw new Error(`Failed to get commitments: ${error.message}`)
  }

  return (data || []).map(mapToCommitment)
}

/**
 * Update commitment status
 */
export async function updateCommitmentStatus(
  commitmentId: string,
  status: CommitmentStatus
): Promise<void> {
  const supabase = await createClient()

  const { error } = await supabase
    .from('commitments')
    .update({ status })
    .eq('id', commitmentId)

  if (error) {
    throw new Error(`Failed to update commitment status: ${error.message}`)
  }
}

/**
 * Record commitment occurrence
 */
export async function recordCommitmentOccurrence(
  commitmentId: string,
  occurrence: {
    detectedVia: 'signal' | 'manual' | 'verification' | 'follow_up'
    proofId?: string
    verified?: boolean
    metadata?: Record<string, any>
  }
): Promise<void> {
  const supabase = await createClient()

  // Record occurrence
  await supabase
    .from('commitment_occurrences')
    .insert({
      commitment_id: commitmentId,
      detected_via: occurrence.detectedVia,
      proof_id: occurrence.proofId,
      verified: occurrence.verified || false,
      metadata: occurrence.metadata || {},
    })

  // Update commitment
  const { data: commitment } = await supabase
    .from('commitments')
    .select('occurrence_count, expected_cadence, metadata, title, organization_id')
    .eq('id', commitmentId)
    .single()

  if (commitment) {
    const newOccurrenceCount = (commitment.occurrence_count || 0) + 1
    const updates: any = {
      occurrence_count: newOccurrenceCount,
      last_occurrence_at: new Date().toISOString(),
      status: 'healthy', // Reset to healthy when occurrence recorded
    }

    // Calculate next occurrence for recurring commitments
    if (commitment.expected_cadence === 'recurring' && commitment.metadata?.interval_days) {
      const intervalDays = commitment.metadata.interval_days as number
      const nextOccurrence = new Date()
      nextOccurrence.setDate(nextOccurrence.getDate() + intervalDays)
      updates.expected_next_occurrence = nextOccurrence.toISOString()
    }

    await supabase
      .from('commitments')
      .update(updates)
      .eq('id', commitmentId)

    // ATTESTATION: Issue attestation for commitment fulfillment
    try {
      const { issueAttestationForCommitment } = await import('@/lib/attestation/attestation-lifecycle')
      await issueAttestationForCommitment(
        commitment.organization_id,
        commitmentId,
        commitment.title
      )
    } catch (error) {
      console.warn('Failed to issue attestation for commitment:', error)
    }
  }
}

/**
 * Mark commitment as violated
 */
export async function markCommitmentViolated(commitmentId: string): Promise<void> {
  const supabase = await createClient()

  const { data: commitment } = await supabase
    .from('commitments')
    .select('violation_count')
    .eq('id', commitmentId)
    .single()

  if (commitment) {
    await supabase
      .from('commitments')
      .update({
        status: 'violated',
        violation_count: (commitment.violation_count || 0) + 1,
      })
      .eq('id', commitmentId)
  }
}

// Helper functions

function mapToCommitment(row: any): Commitment {
  return {
    id: row.id,
    organizationId: row.organization_id,
    title: row.title,
    category: row.category,
    expectedCadence: row.expected_cadence,
    expectedNextOccurrence: new Date(row.expected_next_occurrence),
    toleranceWindowHours: row.tolerance_window_hours,
    ownerType: row.owner_type,
    source: row.source,
    status: row.status,
    guaranteeLinked: row.guarantee_linked,
    createdFromPattern: row.created_from_pattern,
    domain: row.domain,
    metadata: row.metadata || {},
    lastOccurrenceAt: row.last_occurrence_at ? new Date(row.last_occurrence_at) : undefined,
    occurrenceCount: row.occurrence_count || 0,
    violationCount: row.violation_count || 0,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  }
}
