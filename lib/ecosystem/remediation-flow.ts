/**
 * ECOSYSTEM CONVERSION LAYER - Guaranteed Reversal Assist
 * 
 * PHASE 3: Automatic remediation workflows for failed verified actions
 */

import { createClient } from '@/lib/supabase/server'
import { revokeAttestation, createAttestation } from '@/lib/attestation/attestation-model'
import { notifyAttestationEvent } from '@/lib/attestation/webhook-delivery'
import type { AttestationSubjectType } from '@/lib/attestation/attestation-model'

export type RemediationStatus = 'detected' | 'notified' | 'correcting' | 'corrected' | 'failed'

export interface RemediationFlow {
  id: string
  organizationId: string
  attestationId: string
  counterpartySystem: string
  contradictionDetectedAt: Date
  contradictionReason: string
  status: RemediationStatus
  correctedAttestationId?: string
  reversalSteps: string[]
  notifiedAt?: Date
  correctedAt?: Date
}

/**
 * Detect contradiction and create remediation flow
 */
export async function detectContradiction(
  organizationId: string,
  attestationId: string,
  counterpartySystem: string,
  contradictionReason: string
): Promise<RemediationFlow> {
  const supabase = await createClient()

  // Create remediation flow
  const { data: flow } = await supabase
    .from('remediation_flows')
    .insert({
      organization_id: organizationId,
      attestation_id: attestationId,
      counterparty_system: counterpartySystem,
      contradiction_reason: contradictionReason,
      status: 'detected',
    })
    .select()
    .single()

  if (!flow) {
    throw new Error('Failed to create remediation flow')
  }

  // Revoke attestation
  await revokeAttestation(attestationId, `Contradiction: ${contradictionReason}`)

  // Notify counterparty
  await notifyCounterparty(flow.id, counterpartySystem, contradictionReason)

  // Generate reversal steps
  const reversalSteps = await generateReversalSteps(attestationId, contradictionReason)
  await supabase
    .from('remediation_flows')
    .update({ reversal_steps: reversalSteps })
    .eq('id', flow.id)

  return mapToRemediationFlow(flow)
}

/**
 * Notify counterparty of contradiction
 */
async function notifyCounterparty(
  flowId: string,
  counterpartySystem: string,
  reason: string
): Promise<void> {
  const supabase = await createClient()

  const { data: flow } = await supabase
    .from('remediation_flows')
    .select('organization_id, attestation_id')
    .eq('id', flowId)
    .single()

  if (!flow) {
    return
  }

  // Notify via webhook
  await notifyAttestationEvent(flow.organization_id, 'attestation.revoked', {
    attestationId: flow.attestation_id,
    reason: `Contradiction detected: ${reason}`,
    remediationFlowId: flowId,
  })

  // Update flow status
  await supabase
    .from('remediation_flows')
    .update({
      status: 'notified',
      notified_at: new Date().toISOString(),
    })
    .eq('id', flowId)
}

/**
 * Generate reversal steps
 */
async function generateReversalSteps(
  attestationId: string,
  reason: string
): Promise<string[]> {
  const supabase = await createClient()

  const { data: attestation } = await supabase
    .from('attestations')
    .select('subject_type, subject_reference, statement')
    .eq('id', attestationId)
    .single()

  if (!attestation) {
    return ['Attestation not found - manual review required']
  }

  const steps: string[] = []

  // Generate steps based on subject type
  switch (attestation.subject_type) {
    case 'invoice':
      steps.push('1. Verify invoice was not actually collected')
      steps.push('2. Reverse any accounting entries if made')
      steps.push('3. Notify finance team of discrepancy')
      break
    case 'renewal':
      steps.push('1. Verify subscription was not actually cancelled')
      steps.push('2. Restore subscription if cancelled')
      steps.push('3. Notify billing team of discrepancy')
      break
    case 'refund':
      steps.push('1. Verify refund was not actually processed')
      steps.push('2. Reverse refund if processed')
      steps.push('3. Notify customer service team')
      break
    default:
      steps.push('1. Review original action')
      steps.push('2. Determine correct state')
      steps.push('3. Take corrective action')
  }

  steps.push(`4. Reason: ${reason}`)
  steps.push('5. Create corrected attestation after resolution')

  return steps
}

/**
 * Create corrected attestation
 */
export async function createCorrectedAttestation(
  flowId: string,
  correctedStatement: string,
  evidenceHashes?: string[]
): Promise<string> {
  const supabase = await createClient()

  const { data: flow } = await supabase
    .from('remediation_flows')
    .select('organization_id, attestation_id')
    .eq('id', flowId)
    .single()

  if (!flow) {
    throw new Error('Remediation flow not found')
  }

  // Get original attestation
  const { data: original } = await supabase
    .from('attestations')
    .select('subject_type, subject_reference, protocol_id')
    .eq('id', flow.attestation_id)
    .single()

  if (!original) {
    throw new Error('Original attestation not found')
  }

  // Create corrected attestation
  const corrected = await createAttestation(flow.organization_id, {
    protocolId: original.protocol_id,
    subjectType: original.subject_type as AttestationSubjectType,
    subjectReference: original.subject_reference,
    statement: correctedStatement,
    confidenceLevel: 1.0,
    verificationStrategies: ['remediation_correction'],
    evidenceHashes: evidenceHashes || [],
    revocable: true,
    metadata: {
      remediation_flow_id: flowId,
      corrects_attestation_id: flow.attestation_id,
    },
  })

  // Update remediation flow
  await supabase
    .from('remediation_flows')
    .update({
      status: 'corrected',
      corrected_attestation_id: corrected.id,
      corrected_at: new Date().toISOString(),
    })
    .eq('id', flowId)

  return corrected.id
}

/**
 * Get remediation status
 */
export async function getRemediationStatus(
  flowId: string
): Promise<RemediationFlow | null> {
  const supabase = await createClient()

  const { data: flow } = await supabase
    .from('remediation_flows')
    .select('*')
    .eq('id', flowId)
    .single()

  if (!flow) {
    return null
  }

  return mapToRemediationFlow(flow)
}

// Helper functions

function mapToRemediationFlow(row: any): RemediationFlow {
  return {
    id: row.id,
    organizationId: row.organization_id,
    attestationId: row.attestation_id,
    counterpartySystem: row.counterparty_system,
    contradictionDetectedAt: new Date(row.contradiction_detected_at),
    contradictionReason: row.contradiction_reason,
    status: row.status,
    correctedAttestationId: row.corrected_attestation_id,
    reversalSteps: row.reversal_steps || [],
    notifiedAt: row.notified_at ? new Date(row.notified_at) : undefined,
    correctedAt: row.corrected_at ? new Date(row.corrected_at) : undefined,
  }
}
