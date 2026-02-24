/**
 * PROTOCOL / STANDARDIZATION ENGINE - Protocol Proof Pack
 * 
 * PHASE 3: Certifiable proof packs with protocol compliance
 */

import { createClient } from '@/lib/supabase/server'
import { checkProtocolCompliance } from './compliance-checker'
import type { ProtocolComplianceReport } from './compliance-checker'

export interface ProtocolProofPack {
  id: string
  organizationId: string
  protocolSpecId: string
  complianceReportId?: string
  proofPackUri: string
  assuranceReportPdfUri?: string
  checklistResults: Record<string, any>
  complianceEvidenceSummary: Record<string, any>
  runImmutabilityReferences: string[]
  auditExportChecksum?: string
  generatedAt: Date
  expiresAt?: Date
}

/**
 * Generate protocol proof pack
 */
export async function generateProtocolProofPack(
  organizationId: string,
  protocolSpecId: string
): Promise<ProtocolProofPack> {
  const supabase = await createClient()

  // Check compliance first
  const complianceReport = await checkProtocolCompliance(organizationId, protocolSpecId)

  // Gather evidence summary (last 30 days)
  const evidenceSummary = await gatherComplianceEvidence(organizationId, protocolSpecId)

  // Get immutable run references
  const immutabilityRefs = await getImmutabilityReferences(organizationId)

  // Generate audit export checksum
  const auditChecksum = await generateAuditChecksum(organizationId)

  // Generate proof pack URI (would be actual storage in production)
  const proofPackUri = `/api/protocol/proof-packs/${organizationId}/${protocolSpecId}/${Date.now()}`

  // Create proof pack record
  const { data: proofPack } = await supabase
    .from('protocol_proof_packs')
    .insert({
      organization_id: organizationId,
      protocol_spec_id: protocolSpecId,
      compliance_report_id: complianceReport.id,
      proof_pack_uri: proofPackUri,
      checklist_results: complianceReport.details,
      compliance_evidence_summary: evidenceSummary,
      run_immutability_references: immutabilityRefs,
      audit_export_checksum: auditChecksum,
      expires_at: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString(), // 90 days
    })
    .select()
    .single()

  // Generate PDF report (would be actual PDF generation in production)
  const pdfUri = await generateAssuranceReportPDF(proofPack.id, complianceReport)

  // Update with PDF URI
  await supabase
    .from('protocol_proof_packs')
    .update({ assurance_report_pdf_uri: pdfUri })
    .eq('id', proofPack.id)

  return mapToProtocolProofPack({ ...proofPack, assurance_report_pdf_uri: pdfUri })
}

/**
 * Gather compliance evidence summary (last 30 days)
 */
async function gatherComplianceEvidence(
  organizationId: string,
  protocolSpecId: string
): Promise<Record<string, any>> {
  const supabase = await createClient()
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)

  // Get proof anchors
  const { data: proofs } = await supabase
    .from('proof_anchors')
    .select('proof_type, created_at')
    .eq('organization_id', organizationId)
    .gte('created_at', thirtyDaysAgo.toISOString())

  // Get commitments fulfilled
  const { data: occurrences } = await supabase
    .from('commitment_occurrences')
    .select('occurred_at')
    .gte('occurred_at', thirtyDaysAgo.toISOString())
    .in('commitment_id', (
      await supabase
        .from('commitments')
        .select('id')
        .eq('organization_id', organizationId)
    ).data?.map(c => c.id) || [])

  // Get guarantees maintained
  const { data: guaranteeLogs } = await supabase
    .from('guarantee_maintenance_log')
    .select('action_type, created_at')
    .gte('created_at', thirtyDaysAgo.toISOString())
    .in('guarantee_id', (
      await supabase
        .from('guarantees')
        .select('id')
        .eq('user_id', (
          await supabase
            .from('organization_members')
            .select('user_id')
            .eq('organization_id', organizationId)
            .limit(1)
            .single()
        ).data?.user_id || '')
    ).data?.map(g => g.id) || [])

  return {
    proof_count: proofs?.length || 0,
    proof_types: [...new Set((proofs || []).map(p => p.proof_type))],
    commitment_fulfillments: occurrences?.length || 0,
    guarantee_maintenance_actions: guaranteeLogs?.length || 0,
    period_start: thirtyDaysAgo.toISOString(),
    period_end: new Date().toISOString(),
  }
}

/**
 * Get immutability references
 */
async function getImmutabilityReferences(organizationId: string): Promise<string[]> {
  const supabase = await createClient()

  // Get immutable runs (24h+ old)
  const { data: runs } = await supabase
    .from('execution_runs')
    .select('id, created_at')
    .eq('organization_id', organizationId)
    .lte('created_at', new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString())
    .limit(50)

  return (runs || []).map(r => r.id)
}

/**
 * Generate audit export checksum
 */
async function generateAuditChecksum(organizationId: string): Promise<string> {
  const supabase = await createClient()

  // Get action records for checksum
  const { data: actions } = await supabase
    .from('action_records')
    .select('id, domain, action_type, performed_at')
    .eq('organization_id', organizationId)
    .order('performed_at', { ascending: false })
    .limit(1000)

  // Simple checksum (would use crypto in production)
  const dataString = JSON.stringify(actions || [])
  const crypto = await import('crypto')
  return crypto.createHash('sha256').update(dataString).digest('hex').substring(0, 16)
}

/**
 * Generate assurance report PDF (placeholder - would generate actual PDF)
 */
async function generateAssuranceReportPDF(
  proofPackId: string,
  complianceReport: ProtocolComplianceReport
): Promise<string> {
  // In production, this would generate an actual PDF
  // For now, return a placeholder URI
  return `/api/protocol/proof-packs/${proofPackId}/assurance-report.pdf`
}

// Helper functions

function mapToProtocolProofPack(row: any): ProtocolProofPack {
  return {
    id: row.id,
    organizationId: row.organization_id,
    protocolSpecId: row.protocol_spec_id,
    complianceReportId: row.compliance_report_id,
    proofPackUri: row.proof_pack_uri,
    assuranceReportPdfUri: row.assurance_report_pdf_uri,
    checklistResults: row.checklist_results || {},
    complianceEvidenceSummary: row.compliance_evidence_summary || {},
    runImmutabilityReferences: row.run_immutability_references || [],
    auditExportChecksum: row.audit_export_checksum,
    generatedAt: new Date(row.generated_at),
    expiresAt: row.expires_at ? new Date(row.expires_at) : undefined,
  }
}
