/**
 * REGULATORY RECOGNITION LAYER — Immutable evidence ledger.
 * Append-only hash chain; each entry links to previous_hash. Optional platform signature.
 */

import { createClient } from '@/lib/supabase/server'
import { createHash, createHmac } from 'crypto'

export type LedgerRecordType = 'execution' | 'verification' | 'attestation' | 'coverage' | 'claim' | 'settlement'

export interface AppendLedgerInput {
  organizationId: string | null
  recordType: LedgerRecordType
  referenceId: string
  payload?: Record<string, unknown>
}

function canonicalPayload(referenceId: string, recordType: string, payload: Record<string, unknown>, createdAt: string): string {
  const obj: Record<string, unknown> = { referenceId, recordType, payload: payload ?? {}, createdAt }
  return JSON.stringify(obj, Object.keys(obj).sort())
}

function sha256(data: string): string {
  return createHash('sha256').update(data, 'utf8').digest('hex')
}

function signRecord(recordHash: string): string | null {
  const secret = process.env.EXECUTIONOS_LEDGER_SIGNING_SECRET
  if (!secret) return null
  return createHmac('sha256', secret).update(recordHash).digest('hex')
}

/**
 * Append an immutable ledger entry. Computes record_hash from payload + previous_hash; stores signature if key set.
 */
export async function appendEvidenceLedgerEntry(input: AppendLedgerInput): Promise<string> {
  const supabase = await createClient()
  const createdAt = new Date().toISOString()
  const payload = input.payload ?? {}

  const { data: last } = await supabase
    .from('evidence_ledger')
    .select('id, record_hash')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  const previousHash = (last as any)?.record_hash ?? null
  const canonical = canonicalPayload(input.referenceId, input.recordType, payload, createdAt)
  const recordHash = previousHash
    ? sha256(previousHash + ':' + canonical)
    : sha256(canonical)
  const merkleRoot = recordHash
  const signature = signRecord(recordHash)

  // Get current active protocol version ID
  const { getActiveProtocolVersionId } = await import('@/lib/governance/compatibility')
  const protocolVersionId = await getActiveProtocolVersionId()
  
  const { data: row, error } = await supabase
    .from('evidence_ledger')
    .insert({
      organization_id: input.organizationId ?? null,
      record_type: input.recordType,
      reference_id: input.referenceId,
      record_hash: recordHash,
      previous_hash: previousHash,
      merkle_root: merkleRoot,
      payload_json: payload,
      signature: signature ?? null,
      created_at: createdAt,
      protocol_version_id: protocolVersionId, // SECTION 8: Backward compatibility
    })
    .select('id')
    .single()

  if (error) throw error
  return (row as any)?.id ?? ''
}

/**
 * Get ledger entry by id (for verification).
 */
export async function getLedgerEntry(entryId: string): Promise<{
  id: string
  organization_id: string | null
  record_type: string
  reference_id: string
  record_hash: string
  previous_hash: string | null
  merkle_root: string | null
  payload_json: Record<string, unknown>
  signature: string | null
  created_at: string
} | null> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('evidence_ledger')
    .select('*')
    .eq('id', entryId)
    .single()
  return data as any
}

/**
 * Verify hash chain for an entry: recompute record_hash and check previous chain.
 */
export async function verifyLedgerChain(entryId: string): Promise<{
  valid: boolean
  hashIntegrity: boolean
  chainValid: boolean
  signatureValid: boolean
  evidenceSummary: Record<string, unknown>
}> {
  const entry = await getLedgerEntry(entryId)
  if (!entry) {
    return { valid: false, hashIntegrity: false, chainValid: false, signatureValid: false, evidenceSummary: { error: 'not_found' } }
  }

  const canonical = canonicalPayload(entry.reference_id, entry.record_type, entry.payload_json ?? {}, entry.created_at)
  const expectedHash = entry.previous_hash
    ? sha256(entry.previous_hash + ':' + canonical)
    : sha256(canonical)
  const hashIntegrity = expectedHash === entry.record_hash

  let chainValid = true
  if (entry.previous_hash) {
    const supabase = await createClient()
    const { data: prev } = await supabase
      .from('evidence_ledger')
      .select('id, record_hash')
      .eq('record_hash', entry.previous_hash)
      .single()
    chainValid = !!prev
  }

  let signatureValid = true
  if (entry.signature) {
    const secret = process.env.EXECUTIONOS_LEDGER_SIGNING_SECRET
    if (secret) {
      const expectedSig = createHmac('sha256', secret).update(entry.record_hash).digest('hex')
      signatureValid = expectedSig === entry.signature
    } else {
      signatureValid = false
    }
  }

  const valid = hashIntegrity && chainValid && signatureValid
  return {
    valid,
    hashIntegrity,
    chainValid,
    signatureValid,
    evidenceSummary: {
      id: entry.id,
      record_type: entry.record_type,
      reference_id: entry.reference_id,
      created_at: entry.created_at,
      organization_id: entry.organization_id,
    },
  }
}
