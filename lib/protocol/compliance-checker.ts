/**
 * PROTOCOL / STANDARDIZATION ENGINE - Compliance Checker
 * 
 * PHASE 2: Check organization compliance with protocol specs
 */

import { createClient } from '@/lib/supabase/server'
import { getProtocolSpec } from './protocol-spec'
import { getCommitments } from '@/lib/commitment/commitment-model'
import type { ProtocolSpec } from './protocol-spec'

export type ComplianceStatus = 'compliant' | 'partially_compliant' | 'not_compliant'

export interface ProtocolComplianceReport {
  id: string
  organizationId: string
  protocolSpecId: string
  status: ComplianceStatus
  missingItems: string[]
  riskNotes: string[]
  lastCheckedAt: Date
  proofPackUri?: string
  complianceScore: number
  details: Record<string, any>
}

/**
 * Check compliance for an organization with a protocol spec
 */
export async function checkProtocolCompliance(
  organizationId: string,
  protocolSpecId: string
): Promise<ProtocolComplianceReport> {
  const supabase = await createClient()

  // Get protocol spec
  const protocolSpec = await getProtocolSpec(protocolSpecId)
  if (!protocolSpec) {
    throw new Error('Protocol spec not found')
  }

  const missingItems: string[] = []
  const riskNotes: string[] = []
  const details: Record<string, any> = {}

  // Check 1: Required guarantees exist and are active
  const guaranteesCheck = await checkRequiredGuarantees(organizationId, protocolSpec)
  if (!guaranteesCheck.compliant) {
    missingItems.push(...guaranteesCheck.missing)
    riskNotes.push(...guaranteesCheck.risks)
  }
  details.guarantees = guaranteesCheck

  // Check 2: Required commitments exist and are healthy
  const commitmentsCheck = await checkRequiredCommitments(organizationId, protocolSpec)
  if (!commitmentsCheck.compliant) {
    missingItems.push(...commitmentsCheck.missing)
    riskNotes.push(...commitmentsCheck.risks)
  }
  details.commitments = commitmentsCheck

  // Check 3: Verification strategies count met
  const verificationCheck = await checkVerificationStrategies(organizationId, protocolSpec)
  if (!verificationCheck.compliant) {
    missingItems.push(...verificationCheck.missing)
  }
  details.verification = verificationCheck

  // Check 4: Evidence types available
  const evidenceCheck = await checkEvidenceTypes(organizationId, protocolSpec)
  if (!evidenceCheck.compliant) {
    missingItems.push(...evidenceCheck.missing)
  }
  details.evidence = evidenceCheck

  // Check 5: SLA events emitted
  const slaCheck = await checkSLAEvents(organizationId, protocolSpec)
  if (!slaCheck.compliant) {
    missingItems.push(...slaCheck.missing)
  }
  details.sla = slaCheck

  // Check 6: Audit fields available
  const auditCheck = await checkAuditFields(organizationId, protocolSpec)
  if (!auditCheck.compliant) {
    missingItems.push(...auditCheck.missing)
  }
  details.audit = auditCheck

  // Calculate compliance score
  const checks = [
    guaranteesCheck,
    commitmentsCheck,
    verificationCheck,
    evidenceCheck,
    slaCheck,
    auditCheck,
  ]
  const compliantChecks = checks.filter(c => c.compliant).length
  const complianceScore = Math.round((compliantChecks / checks.length) * 100)

  // Determine status
  let status: ComplianceStatus
  if (complianceScore === 100) {
    status = 'compliant'
  } else if (complianceScore >= 70) {
    status = 'partially_compliant'
  } else {
    status = 'not_compliant'
  }

  // Upsert compliance report
  const { data: existing } = await supabase
    .from('protocol_compliance_reports')
    .select('id')
    .eq('organization_id', organizationId)
    .eq('protocol_spec_id', protocolSpecId)
    .single()

  const reportData = {
    organization_id: organizationId,
    protocol_spec_id: protocolSpecId,
    status,
    missing_items: missingItems,
    risk_notes: riskNotes,
    compliance_score: complianceScore,
    details,
    last_checked_at: new Date().toISOString(),
  }

  if (existing) {
    await supabase
      .from('protocol_compliance_reports')
      .update(reportData)
      .eq('id', existing.id)
  } else {
    await supabase
      .from('protocol_compliance_reports')
      .insert(reportData)
  }

  // Get updated report
  const { data: report } = await supabase
    .from('protocol_compliance_reports')
    .select('*')
    .eq('organization_id', organizationId)
    .eq('protocol_spec_id', protocolSpecId)
    .single()

  return mapToComplianceReport(report!)
}

/**
 * Check required guarantees
 */
async function checkRequiredGuarantees(
  organizationId: string,
  protocolSpec: ProtocolSpec
): Promise<{ compliant: boolean; missing: string[]; risks: string[] }> {
  const supabase = await createClient()

  // Get user ID from organization
  const { data: orgMember } = await supabase
    .from('organization_members')
    .select('user_id')
    .eq('organization_id', organizationId)
    .limit(1)
    .single()

  if (!orgMember) {
    return { compliant: false, missing: ['Organization member not found'], risks: [] }
  }

  const { data: guarantees } = await supabase
    .from('guarantees')
    .select('type, status')
    .eq('user_id', orgMember.user_id)

  const existingTypes = new Set((guarantees || []).map(g => g.type))
  const missing: string[] = []
  const risks: string[] = []

  for (const requiredType of protocolSpec.requiredGuarantees) {
    if (!existingTypes.has(requiredType)) {
      missing.push(`Missing guarantee: ${requiredType}`)
    } else {
      // Check if guarantee is active
      const guarantee = guarantees?.find(g => g.type === requiredType)
      if (guarantee && guarantee.status !== 'active') {
        risks.push(`Guarantee ${requiredType} is ${guarantee.status}`)
      }
    }
  }

  return {
    compliant: missing.length === 0 && risks.length === 0,
    missing,
    risks,
  }
}

/**
 * Check required commitments
 */
async function checkRequiredCommitments(
  organizationId: string,
  protocolSpec: ProtocolSpec
): Promise<{ compliant: boolean; missing: string[]; risks: string[] }> {
  const commitments = await getCommitments(organizationId, {})

  const existingTypes = new Set<string>(
    commitments.map(c => {
      // Map commitment category/title to commitment type
      if (c.title.toLowerCase().includes('invoice')) return 'monthly_invoice'
      if (c.title.toLowerCase().includes('renewal')) return 'renewal_notification'
      return c.category as string
    })
  )

  const missing: string[] = []
  const risks: string[] = []

  for (const requiredType of protocolSpec.requiredCommitments) {
    if (!existingTypes.has(requiredType)) {
      missing.push(`Missing commitment: ${requiredType}`)
    } else {
      // Check if commitment is healthy
      const commitment = commitments.find(c => {
        const mappedType = c.title.toLowerCase().includes('invoice')
          ? 'monthly_invoice'
          : c.title.toLowerCase().includes('renewal')
          ? 'renewal_notification'
          : c.category
        return mappedType === requiredType
      })

      if (commitment && commitment.status !== 'healthy') {
        risks.push(`Commitment ${requiredType} is ${commitment.status}`)
      }
    }
  }

  return {
    compliant: missing.length === 0 && risks.length === 0,
    missing,
    risks,
  }
}

/**
 * Check verification strategies count
 */
async function checkVerificationStrategies(
  organizationId: string,
  protocolSpec: ProtocolSpec
): Promise<{ compliant: boolean; missing: string[] }> {
  const supabase = await createClient()

  // Count verification strategies (preemptive strategies)
  const { data: strategies } = await supabase
    .from('preemptive_strategies')
    .select('id')
    .limit(protocolSpec.requiredVerificationStrategiesCount)

  const count = strategies?.length || 0
  const missing: string[] = []

  if (count < protocolSpec.requiredVerificationStrategiesCount) {
    missing.push(
      `Need ${protocolSpec.requiredVerificationStrategiesCount} verification strategies, have ${count}`
    )
  }

  return {
    compliant: count >= protocolSpec.requiredVerificationStrategiesCount,
    missing,
  }
}

/**
 * Check evidence types
 */
async function checkEvidenceTypes(
  organizationId: string,
  protocolSpec: ProtocolSpec
): Promise<{ compliant: boolean; missing: string[] }> {
  const supabase = await createClient()

  // Get proof anchors to check evidence types
  const { data: proofs } = await supabase
    .from('proof_anchors')
    .select('proof_type')
    .eq('organization_id', organizationId)
    .limit(100)

  const existingTypes = new Set((proofs || []).map(p => p.proof_type))
  const missing: string[] = []

  for (const requiredType of protocolSpec.requiredEvidenceTypes) {
    if (!existingTypes.has(requiredType)) {
      missing.push(`Missing evidence type: ${requiredType}`)
    }
  }

  return {
    compliant: missing.length === 0,
    missing,
  }
}

/**
 * Check SLA events
 */
async function checkSLAEvents(
  organizationId: string,
  protocolSpec: ProtocolSpec
): Promise<{ compliant: boolean; missing: string[] }> {
  const supabase = await createClient()

  // Get SLA events
  const { data: events } = await supabase
    .from('sla_events')
    .select('event_type')
    .eq('organization_id', organizationId)
    .limit(100)

  const existingTypes = new Set((events || []).map(e => e.event_type))
  const missing: string[] = []

  for (const requiredType of protocolSpec.requiredSLAEvents) {
    if (!existingTypes.has(requiredType)) {
      missing.push(`Missing SLA event type: ${requiredType}`)
    }
  }

  return {
    compliant: missing.length === 0,
    missing,
  }
}

/**
 * Check audit fields
 */
async function checkAuditFields(
  organizationId: string,
  protocolSpec: ProtocolSpec
): Promise<{ compliant: boolean; missing: string[] }> {
  // Check if audit export includes required fields
  // This would check the actual export schema
  // For now, assume compliant if action records exist
  const supabase = await createClient()

  const { data: actions } = await supabase
    .from('action_records')
    .select('domain, action_type, performed_at')
    .limit(1)
    .single()

  const missing: string[] = []

  if (!actions) {
    missing.push('No action records found for audit')
  } else {
    // Check if required fields are present in action records
    const availableFields = Object.keys(actions)
    for (const requiredField of protocolSpec.requiredAuditFields) {
      if (!availableFields.includes(requiredField)) {
        missing.push(`Missing audit field: ${requiredField}`)
      }
    }
  }

  return {
    compliant: missing.length === 0,
    missing,
  }
}

// Helper functions

function mapToComplianceReport(row: any): ProtocolComplianceReport {
  return {
    id: row.id,
    organizationId: row.organization_id,
    protocolSpecId: row.protocol_spec_id,
    status: row.status,
    missingItems: row.missing_items || [],
    riskNotes: row.risk_notes || [],
    lastCheckedAt: new Date(row.last_checked_at),
    proofPackUri: row.proof_pack_uri,
    complianceScore: parseFloat(row.compliance_score || 0),
    details: row.details || {},
  }
}
