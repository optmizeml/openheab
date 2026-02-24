/**
 * ENFORCEMENT — Operational Violations
 * 
 * Records protocol violations for audit and remediation.
 */

import { createClient } from '@/lib/supabase/server'

export type ViolationType =
  | 'bypassed_executionos'
  | 'redundant_execution'
  | 'counterfactual_execution'
  | 'noncompliant_native_required'

export interface CreateViolationInput {
  organizationId: string
  violationType: ViolationType
  subjectType: string
  subjectFingerprint: string
  description: string
  severity: 'info' | 'warning' | 'critical' | 'fatal'
  externalSystem?: string
  workflowName?: string
  metadata?: Record<string, unknown>
}

/**
 * Create operational violation record.
 */
export async function createOperationalViolation(
  input: CreateViolationInput
): Promise<string> {
  const supabase = await createClient()

  const { data: violation, error } = await supabase
    .from('operational_violations')
    .insert({
      organization_id: input.organizationId,
      violation_type: input.violationType,
      subject_type: input.subjectType,
      subject_fingerprint: input.subjectFingerprint,
      description: input.description,
      severity: input.severity,
      metadata: {
        ...(input.metadata || {}),
        ...(input.externalSystem != null && { external_system: input.externalSystem }),
        ...(input.workflowName != null && { workflow_name: input.workflowName }),
      },
      status: 'open',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .select('id')
    .single()

  if (error || !violation) {
    throw new Error(`Failed to create violation: ${error?.message}`)
  }

  return violation.id
}

export interface CreateBypassViolationInput {
  organizationId?: string
  externalSystem: string
  workflowName?: string
  subjectType: string
  subjectFingerprint: string
  performedAction?: string
}

/**
 * Record a bypass violation (action performed outside ExecutionOS).
 */
export async function createBypassViolation(
  input: CreateBypassViolationInput
): Promise<string> {
  const organizationId = input.organizationId ?? ''
  const description = [
    input.externalSystem,
    input.workflowName,
    input.performedAction,
  ]
    .filter(Boolean)
    .join(' — ')
  return createOperationalViolation({
    organizationId,
    violationType: 'bypassed_executionos',
    subjectType: input.subjectType,
    subjectFingerprint: input.subjectFingerprint,
    description: description || 'Bypass recorded',
    severity: 'info',
    metadata: {
      externalSystem: input.externalSystem,
      workflowName: input.workflowName,
      performedAction: input.performedAction,
    },
  })
}

export interface CreateGateViolationInput {
  organizationId?: string
  externalSystem: string
  workflowName?: string
  subjectType: string
  subjectFingerprint: string
  intendedAction?: string
  reason?: string
}

/**
 * Record a gate violation (action attempted without required verification).
 */
export async function createGateViolation(
  input: CreateGateViolationInput
): Promise<string> {
  const organizationId = input.organizationId ?? ''
  const description = [input.externalSystem, input.workflowName].filter(Boolean).join(' — ') || 'Gate violation'
  return createOperationalViolation({
    organizationId,
    violationType: 'noncompliant_native_required',
    subjectType: input.subjectType,
    subjectFingerprint: input.subjectFingerprint,
    description,
    severity: 'warning',
    metadata: {
      externalSystem: input.externalSystem,
      workflowName: input.workflowName,
      intendedAction: input.intendedAction,
      reason: input.reason,
    },
  })
}
