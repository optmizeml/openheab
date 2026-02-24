/**
 * RRL — Evidence pack generator for auditors.
 * Returns ledger entries, attestations, verification sources, coverage decisions, claims, signatures.
 */

import { createClient } from '@/lib/supabase/server'

export interface EvidencePackOptions {
  organizationId: string
  startDate: string
  endDate: string
}

export interface EvidencePack {
  organizationId: string
  dateRange: { start: string; end: string }
  generatedAt: string
  ledgerEntries: Array<{
    id: string
    record_type: string
    reference_id: string
    record_hash: string
    previous_hash: string | null
    merkle_root: string | null
    signature: string | null
    created_at: string
    payload_json: Record<string, unknown>
  }>
  attestations: Array<{ id: string; subject_type: string; subject_reference: string; statement: string; created_at: string }>
  authoritativeStates: Array<{ id: string; subject_type: string; subject_fingerprint: string; state: string; verified_at: string }>
  coveredExecutions: Array<{ id: string; delegation_intent_id: string; coverage_amount: number; created_at: string }>
  liabilityClaims: Array<{ id: string; covered_execution_id: string; trigger_type: string; claim_status: string; created_at: string }>
  signatures: Array<{ ledger_entry_id: string; signature_present: boolean }>
  auditorSummary: {
    totalLedgerEntries: number
    totalAttestations: number
    totalVerifications: number
    totalCoveredExecutions: number
    totalClaims: number
    signedEntries: number
  }
}

/**
 * Generate evidence pack for an organization and date range.
 * JSON + auditor-readable summary.
 */
export async function generateEvidencePack(options: EvidencePackOptions): Promise<EvidencePack> {
  const supabase = await createClient()
  const { organizationId, startDate, endDate } = options
  const start = new Date(startDate).toISOString()
  const end = new Date(endDate).toISOString()

  const [
    { data: ledgerRows },
    { data: attestationRows },
    { data: stateRows },
    coverageResult,
  ] = await Promise.all([
    supabase
      .from('evidence_ledger')
      .select('id, record_type, reference_id, record_hash, previous_hash, merkle_root, signature, created_at, payload_json')
      .eq('organization_id', organizationId)
      .gte('created_at', start)
      .lte('created_at', end)
      .order('created_at'),
    supabase
      .from('attestations')
      .select('id, subject_type, subject_reference, statement, created_at')
      .eq('organization_id', organizationId)
      .gte('created_at', start)
      .lte('created_at', end)
      .order('created_at'),
    supabase
      .from('authoritative_states')
      .select('id, subject_type, subject_fingerprint, state, verified_at')
      .eq('organization_id', organizationId)
      .gte('verified_at', start)
      .lte('verified_at', end)
      .order('verified_at'),
    supabase.from('liability_coverages').select('id').eq('organization_id', organizationId),
  ])

  const coverageIdList = ((coverageResult?.data ?? []) as any[]).map((x) => x.id)
  const { data: coveredExecutions } = coverageIdList.length
    ? await supabase
        .from('covered_executions')
        .select('id, delegation_intent_id, coverage_amount, created_at')
        .in('coverage_id', coverageIdList)
        .gte('created_at', start)
        .lte('created_at', end)
        .order('created_at')
    : { data: [] }

  const coveredIds = (coveredExecutions ?? []).map((c: any) => c.id)
  const { data: claimRows } = coveredIds.length
    ? await supabase
        .from('liability_claims')
        .select('id, covered_execution_id, trigger_type, claim_status, created_at')
        .in('covered_execution_id', coveredIds)
        .gte('created_at', start)
        .lte('created_at', end)
    : { data: [] }

  const claimData = claimRows ?? []
  const ledger = (ledgerRows ?? []) as any[]
  const signatures = ledger.map((e) => ({ ledger_entry_id: e.id, signature_present: !!e.signature }))

  const auditorSummary = {
    totalLedgerEntries: ledger.length,
    totalAttestations: (attestationRows ?? []).length,
    totalVerifications: (stateRows ?? []).length,
    totalCoveredExecutions: (coveredExecutions ?? []).length,
    totalClaims: claimData.length,
    signedEntries: ledger.filter((e) => e.signature).length,
  }

  return {
    organizationId,
    dateRange: { start: startDate, end: endDate },
    generatedAt: new Date().toISOString(),
    ledgerEntries: ledger,
    attestations: (attestationRows ?? []).map((r: any) => ({
      id: r.id,
      subject_type: r.subject_type,
      subject_reference: r.subject_reference,
      statement: r.statement,
      created_at: r.created_at,
    })),
    authoritativeStates: (stateRows ?? []).map((r: any) => ({
      id: r.id,
      subject_type: r.subject_type,
      subject_fingerprint: r.subject_fingerprint,
      state: r.state,
      verified_at: r.verified_at,
    })),
    coveredExecutions: (coveredExecutions ?? []).map((r: any) => ({
      id: r.id,
      delegation_intent_id: r.delegation_intent_id,
      coverage_amount: r.coverage_amount,
      created_at: r.created_at,
    })),
    liabilityClaims: claimData.map((r: any) => ({
      id: r.id,
      covered_execution_id: r.covered_execution_id,
      trigger_type: r.trigger_type,
      claim_status: r.claim_status,
      created_at: r.created_at,
    })),
    signatures,
    auditorSummary,
  }
}
