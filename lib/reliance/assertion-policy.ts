/**
 * RELIANCE LAYER - Assertion Policies
 * 
 * PHASE 1: Define when attestations are required
 */

import { createClient } from '@/lib/supabase/server'
import { getAttestation, getAttestationStatus } from '@/lib/attestation/attestation-model'
import type { AttestationSubjectType } from '@/lib/attestation/attestation-model'

export type PolicyType = 'inbound' | 'outbound'
export type RequirementType = 'must_have_valid_attestation' | 'must_have_recent_attestation' | 'must_be_protocol_compliant'
export type EnforcementMode = 'block' | 'warn' | 'observe'

export interface AssertionPolicy {
  id: string
  organizationId: string
  policyType: PolicyType
  subjectType: AttestationSubjectType
  requirement: RequirementType
  validityWindowSeconds?: number
  enforcementMode: EnforcementMode
  isActive: boolean
  createdAt: Date
  updatedAt: Date
}

export interface PolicyCheckResult {
  passed: boolean
  warned: boolean
  attestationId?: string
  reason?: string
}

/**
 * Create assertion policy
 */
export async function createAssertionPolicy(
  organizationId: string,
  policy: {
    policyType: PolicyType
    subjectType: AttestationSubjectType
    requirement: RequirementType
    validityWindowSeconds?: number
    enforcementMode?: EnforcementMode
  }
): Promise<AssertionPolicy> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('assertion_policies')
    .insert({
      organization_id: organizationId,
      policy_type: policy.policyType,
      subject_type: policy.subjectType,
      requirement: policy.requirement,
      validity_window_seconds: policy.validityWindowSeconds,
      enforcement_mode: policy.enforcementMode || 'block',
      is_active: true,
    })
    .select()
    .single()

  if (error) {
    throw new Error(`Failed to create assertion policy: ${error.message}`)
  }

  return mapToAssertionPolicy(data)
}

/**
 * Get active policies for organization
 */
export async function getActivePolicies(
  organizationId: string,
  filters?: {
    policyType?: PolicyType
    subjectType?: AttestationSubjectType
  }
): Promise<AssertionPolicy[]> {
  const supabase = await createClient()

  let query = supabase
    .from('assertion_policies')
    .select('*')
    .eq('organization_id', organizationId)
    .eq('is_active', true)

  if (filters?.policyType) {
    query = query.eq('policy_type', filters.policyType)
  }
  if (filters?.subjectType) {
    query = query.eq('subject_type', filters.subjectType)
  }

  const { data, error } = await query

  if (error) {
    throw new Error(`Failed to get policies: ${error.message}`)
  }

  return (data || []).map(mapToAssertionPolicy)
}

/**
 * Check if operation meets policy requirements
 */
export async function checkPolicyRequirement(
  organizationId: string,
  subjectType: AttestationSubjectType,
  subjectReference: string,
  policyType: PolicyType = 'outbound'
): Promise<PolicyCheckResult> {
  const supabase = await createClient()

  // Get relevant policies
  const policies = await getActivePolicies(organizationId, {
    policyType,
    subjectType,
  })

  if (policies.length === 0) {
    return { passed: true, warned: false } // No policies = no requirement
  }

  // Check each policy
  for (const policy of policies) {
    const checkResult = await checkSinglePolicy(policy, subjectReference)
    
    if (!checkResult.passed) {
      // Record check failure
      await supabase
        .from('reliance_policy_checks')
        .insert({
          organization_id: organizationId,
          policy_id: policy.id,
          subject_type: subjectType,
          subject_reference: subjectReference,
          check_result: policy.enforcementMode === 'warn' ? 'warned' : 'failed',
          attestation_id: checkResult.attestationId,
        })

      if (policy.enforcementMode === 'block') {
        return {
          passed: false,
          warned: false,
          reason: checkResult.reason || 'Policy requirement not met',
        }
      } else if (policy.enforcementMode === 'warn') {
        return {
          passed: true,
          warned: true,
          reason: checkResult.reason || 'Policy requirement not met',
        }
      }
    } else {
      // Record check success
      await supabase
        .from('reliance_policy_checks')
        .insert({
          organization_id: organizationId,
          policy_id: policy.id,
          subject_type: subjectType,
          subject_reference: subjectReference,
          check_result: 'passed',
          attestation_id: checkResult.attestationId,
        })
    }
  }

  return { passed: true, warned: false }
}

/**
 * Check single policy requirement
 */
async function checkSinglePolicy(
  policy: AssertionPolicy,
  subjectReference: string
): Promise<PolicyCheckResult> {
  const supabase = await createClient()

  // Find attestation for this subject
  const { data: attestations } = await supabase
    .from('attestations')
    .select('*')
    .eq('organization_id', policy.organizationId)
    .eq('subject_type', policy.subjectType)
    .eq('subject_reference', subjectReference)
    .is('revoked_at', null)
    .order('issued_at', { ascending: false })
    .limit(1)

  if (!attestations || attestations.length === 0) {
    return {
      passed: false,
      warned: false,
      reason: 'No attestation found',
    }
  }

  const attestation = attestations[0]

  // Check requirement type
  if (policy.requirement === 'must_have_valid_attestation') {
    const status = getAttestationStatus({
      revokedAt: attestation.revoked_at ? new Date(attestation.revoked_at) : undefined,
      expiresAt: attestation.expires_at ? new Date(attestation.expires_at) : undefined,
    } as any)

    if (status !== 'valid') {
      return {
        passed: false,
        warned: false,
        reason: `Attestation status: ${status}`,
      }
    }
  } else if (policy.requirement === 'must_have_recent_attestation') {
    const issuedAt = new Date(attestation.issued_at)
    const ageSeconds = (Date.now() - issuedAt.getTime()) / 1000

    if (policy.validityWindowSeconds && ageSeconds > policy.validityWindowSeconds) {
      return {
        passed: false,
        warned: false,
        reason: `Attestation too old: ${Math.floor(ageSeconds)}s > ${policy.validityWindowSeconds}s`,
      }
    }
  } else if (policy.requirement === 'must_be_protocol_compliant') {
    if (!attestation.protocol_id) {
      return {
        passed: false,
        warned: false,
        reason: 'Attestation not linked to protocol',
      }
    }

    // Check protocol compliance
    const { data: compliance } = await supabase
      .from('protocol_compliance_reports')
      .select('status')
      .eq('organization_id', policy.organizationId)
      .eq('protocol_spec_id', attestation.protocol_id)
      .single()

    if (!compliance || compliance.status !== 'compliant') {
      return {
        passed: false,
        warned: false,
        reason: `Protocol compliance: ${compliance?.status || 'unknown'}`,
      }
    }
  }

  return {
    passed: true,
    warned: false,
    attestationId: attestation.id,
  }
}

// Helper functions

function mapToAssertionPolicy(row: any): AssertionPolicy {
  return {
    id: row.id,
    organizationId: row.organization_id,
    policyType: row.policy_type,
    subjectType: row.subject_type,
    requirement: row.requirement,
    validityWindowSeconds: row.validity_window_seconds,
    enforcementMode: row.enforcement_mode,
    isActive: row.is_active,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  }
}
