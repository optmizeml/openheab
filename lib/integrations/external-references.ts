/**
 * PHASE 3: External Reference Mapping
 * 
 * Map external system IDs to responsibilities/goals/runs
 * Lets CRMs correlate records
 */

import { createClient } from '@/lib/supabase/server'

export interface ExternalReference {
  id: string
  organizationId: string
  externalSystem: string
  externalId: string
  responsibilityId?: string
  goalId?: string
  runId?: string
  metadata?: Record<string, unknown>
  createdAt: string
}

/**
 * Create external reference
 */
export async function createExternalReference(
  organizationId: string,
  externalSystem: string,
  externalId: string,
  responsibilityId?: string,
  goalId?: string,
  runId?: string,
  metadata?: Record<string, unknown>
): Promise<ExternalReference> {
  const supabase = await createClient()
  
  const { data: ref, error } = await supabase
    .from('external_references')
    .upsert({
      organization_id: organizationId,
      external_system: externalSystem,
      external_id: externalId,
      responsibility_id: responsibilityId || null,
      goal_id: goalId || null,
      run_id: runId || null,
      metadata: metadata || {},
    })
    .select()
    .single()
  
  if (error || !ref) {
    throw new Error(`Failed to create external reference: ${error?.message}`)
  }
  
  return {
    id: ref.id,
    organizationId: ref.organization_id,
    externalSystem: ref.external_system,
    externalId: ref.external_id,
    responsibilityId: ref.responsibility_id || undefined,
    goalId: ref.goal_id || undefined,
    runId: ref.run_id || undefined,
    metadata: ref.metadata || undefined,
    createdAt: ref.created_at,
  }
}

/**
 * Get external reference by external ID
 */
export async function getExternalReference(
  organizationId: string,
  externalSystem: string,
  externalId: string
): Promise<ExternalReference | null> {
  const supabase = await createClient()
  
  const { data: ref } = await supabase
    .from('external_references')
    .select('*')
    .eq('organization_id', organizationId)
    .eq('external_system', externalSystem)
    .eq('external_id', externalId)
    .single()
  
  if (!ref) {
    return null
  }
  
  return {
    id: ref.id,
    organizationId: ref.organization_id,
    externalSystem: ref.external_system,
    externalId: ref.external_id,
    responsibilityId: ref.responsibility_id || undefined,
    goalId: ref.goal_id || undefined,
    runId: ref.run_id || undefined,
    metadata: ref.metadata || undefined,
    createdAt: ref.created_at,
  }
}
