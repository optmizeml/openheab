/**
 * RELIANCE LAYER - Dependency Contracts
 * 
 * PHASE 6: Systems declare their requirements
 */

import { createClient } from '@/lib/supabase/server'
import type { AttestationSubjectType } from '@/lib/attestation/attestation-model'

export type RevocationHandlingMode = 'revert' | 'notify' | 'ignore'

export interface DependencyContract {
  id: string
  organizationId: string
  systemName: string
  requiredAttestationTypes: AttestationSubjectType[]
  protocolMinimumVersion?: string
  revocationHandlingMode: RevocationHandlingMode
  isActive: boolean
  createdAt: Date
  updatedAt: Date
}

/**
 * Create dependency contract
 */
export async function createDependencyContract(
  organizationId: string,
  contract: {
    systemName: string
    requiredAttestationTypes: AttestationSubjectType[]
    protocolMinimumVersion?: string
    revocationHandlingMode?: RevocationHandlingMode
  }
): Promise<DependencyContract> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('dependency_contracts')
    .insert({
      organization_id: organizationId,
      system_name: contract.systemName,
      required_attestation_types: contract.requiredAttestationTypes,
      protocol_minimum_version: contract.protocolMinimumVersion,
      revocation_handling_mode: contract.revocationHandlingMode || 'revert',
      is_active: true,
    })
    .select()
    .single()

  if (error) {
    throw new Error(`Failed to create dependency contract: ${error.message}`)
  }

  return mapToDependencyContract(data)
}

/**
 * Get dependency contracts for organization
 */
export async function getDependencyContracts(
  organizationId: string
): Promise<DependencyContract[]> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('dependency_contracts')
    .select('*')
    .eq('organization_id', organizationId)
    .eq('is_active', true)
    .order('created_at', { ascending: false })

  if (error) {
    throw new Error(`Failed to get dependency contracts: ${error.message}`)
  }

  return (data || []).map(mapToDependencyContract)
}

/**
 * Check if operation meets dependency contract requirements
 */
export async function checkDependencyContract(
  organizationId: string,
  subjectType: AttestationSubjectType,
  attestationId?: string
): Promise<{
  meetsRequirements: boolean
  contracts: DependencyContract[]
  missingRequirements: string[]
}> {
  const contracts = await getDependencyContracts(organizationId)

  const relevantContracts = contracts.filter(c =>
    c.requiredAttestationTypes.includes(subjectType)
  )

  if (relevantContracts.length === 0) {
    return {
      meetsRequirements: true,
      contracts: [],
      missingRequirements: [],
    }
  }

  const missingRequirements: string[] = []

  for (const contract of relevantContracts) {
    if (!attestationId) {
      missingRequirements.push(`${contract.systemName} requires ${subjectType} attestation`)
      continue
    }

    // Check protocol version if required
    if (contract.protocolMinimumVersion) {
      const supabase = await createClient()
      const { data: attestation } = await supabase
        .from('attestations')
        .select('protocol_id')
        .eq('id', attestationId)
        .single()

      if (attestation?.protocol_id) {
        const { data: protocol } = await supabase
          .from('protocol_specs')
          .select('version')
          .eq('id', attestation.protocol_id)
          .single()

        if (protocol && compareVersions(protocol.version, contract.protocolMinimumVersion) < 0) {
          missingRequirements.push(
            `${contract.systemName} requires protocol version >= ${contract.protocolMinimumVersion}, got ${protocol.version}`
          )
        }
      }
    }
  }

  return {
    meetsRequirements: missingRequirements.length === 0,
    contracts: relevantContracts,
    missingRequirements,
  }
}

/**
 * Compare version strings (simple comparison)
 */
function compareVersions(v1: string, v2: string): number {
  const parts1 = v1.split('.').map(Number)
  const parts2 = v2.split('.').map(Number)

  for (let i = 0; i < Math.max(parts1.length, parts2.length); i++) {
    const p1 = parts1[i] || 0
    const p2 = parts2[i] || 0

    if (p1 < p2) return -1
    if (p1 > p2) return 1
  }

  return 0
}

// Helper functions

function mapToDependencyContract(row: any): DependencyContract {
  return {
    id: row.id,
    organizationId: row.organization_id,
    systemName: row.system_name,
    requiredAttestationTypes: row.required_attestation_types || [],
    protocolMinimumVersion: row.protocol_minimum_version,
    revocationHandlingMode: row.revocation_handling_mode,
    isActive: row.is_active,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  }
}
