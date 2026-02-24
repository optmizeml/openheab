/**
 * PROTOCOL / STANDARDIZATION ENGINE - ProtocolSpec Model
 * 
 * PHASE 1: Core ProtocolSpec entity
 */

import { createClient } from '@/lib/supabase/server'

export type ProtocolCategory = 'finops' | 'support' | 'compliance' | 'revenue' | 'operations'

export interface ProtocolSpec {
  id: string
  name: string
  version: string
  category: ProtocolCategory
  description: string
  requiredGuarantees: string[]
  requiredCommitments: string[]
  requiredVerificationStrategiesCount: number
  requiredEvidenceTypes: string[]
  requiredSLAEvents: string[]
  requiredAuditFields: string[]
  enforcementRulesJson: Record<string, any>
  isActive: boolean
  createdAt: Date
  updatedAt: Date
}

/**
 * Get all active protocol specs
 */
export async function getActiveProtocolSpecs(
  category?: ProtocolCategory
): Promise<ProtocolSpec[]> {
  const supabase = await createClient()

  let query = supabase
    .from('protocol_specs')
    .select('*')
    .eq('is_active', true)
    .order('name', { ascending: true })

  if (category) {
    query = query.eq('category', category)
  }

  const { data, error } = await query

  if (error) {
    throw new Error(`Failed to get protocol specs: ${error.message}`)
  }

  return (data || []).map(mapToProtocolSpec)
}

/**
 * Get protocol spec by ID
 */
export async function getProtocolSpec(specId: string): Promise<ProtocolSpec | null> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('protocol_specs')
    .select('*')
    .eq('id', specId)
    .single()

  if (error) {
    if (error.code === 'PGRST116') {
      return null
    }
    throw new Error(`Failed to get protocol spec: ${error.message}`)
  }

  return mapToProtocolSpec(data)
}

/**
 * Create a new protocol spec (system only)
 */
export async function createProtocolSpec(
  spec: {
    name: string
    version: string
    category: ProtocolCategory
    description: string
    requiredGuarantees?: string[]
    requiredCommitments?: string[]
    requiredVerificationStrategiesCount?: number
    requiredEvidenceTypes?: string[]
    requiredSLAEvents?: string[]
    requiredAuditFields?: string[]
    enforcementRulesJson?: Record<string, any>
  }
): Promise<ProtocolSpec> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('protocol_specs')
    .insert({
      name: spec.name,
      version: spec.version,
      category: spec.category,
      description: spec.description,
      required_guarantees: spec.requiredGuarantees || [],
      required_commitments: spec.requiredCommitments || [],
      required_verification_strategies_count: spec.requiredVerificationStrategiesCount || 0,
      required_evidence_types: spec.requiredEvidenceTypes || [],
      required_sla_events: spec.requiredSLAEvents || [],
      required_audit_fields: spec.requiredAuditFields || [],
      enforcement_rules_json: spec.enforcementRulesJson || {},
    })
    .select()
    .single()

  if (error) {
    throw new Error(`Failed to create protocol spec: ${error.message}`)
  }

  return mapToProtocolSpec(data)
}

// Helper functions

function mapToProtocolSpec(row: any): ProtocolSpec {
  return {
    id: row.id,
    name: row.name,
    version: row.version,
    category: row.category,
    description: row.description,
    requiredGuarantees: row.required_guarantees || [],
    requiredCommitments: row.required_commitments || [],
    requiredVerificationStrategiesCount: row.required_verification_strategies_count || 0,
    requiredEvidenceTypes: row.required_evidence_types || [],
    requiredSLAEvents: row.required_sla_events || [],
    requiredAuditFields: row.required_audit_fields || [],
    enforcementRulesJson: row.enforcement_rules_json || {},
    isActive: row.is_active,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  }
}
