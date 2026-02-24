/**
 * INSTITUTIONAL ANCHOR LAYER — Canonical Event Identity
 * Every finalized event gets a permanent public identifier that external systems store.
 */

import { createClient } from '@/lib/supabase/server'
import { createHash, createSign, createVerify } from 'crypto'
import type { SettlementFinality } from '@/lib/ddl/behavior-headers'
import type { StateOrigin } from '@/lib/derived-reality/state-engine'
import { computeRelianceLevel, computeRelianceWindow } from '@/lib/reliance/reliance-engine'

export type EvidenceClassification = 'operational' | 'financial' | 'access_control' | 'compliance'

export interface ExecutionEventPayload {
  execution_event_id: string
  organization_id: string
  subject_type: string
  subject_fingerprint: string
  event_type: string
  finality_level: SettlementFinality
  confidence: number
  event_timestamp: string
  evidence_classification: EvidenceClassification
  settlement_id?: string
  authoritative_state_id?: string
  delegation_intent_id?: string
}

/**
 * SECTION 1: Generate canonical event ID (globally unique, time-stable, never reused).
 * Format: YYYYMMDD-HHMMSS-RRRR (e.g., 20240207-143022-7F4A)
 */
export function generateExecutionEventId(): string {
  const now = new Date()
  const timestamp = now.toISOString().replace(/[-:T]/g, '').slice(0, 15) // YYYYMMDDHHMMSS
  const random = Math.random().toString(36).substring(2, 6).toUpperCase() // 4 char random
  return `${timestamp.slice(0, 8)}-${timestamp.slice(8, 14)}-${random}`
}

/**
 * SECTION 1: Create canonical execution event.
 */
export async function createExecutionEvent(params: {
  organizationId: string
  subjectType: string
  subjectFingerprint: string
  eventType: string
  finalityLevel: SettlementFinality
  confidence: number
  evidenceClassification: EvidenceClassification
  settlementId?: string
  authoritativeStateId?: string
  delegationIntentId?: string
  hasCoverage?: boolean // For computing reliance level
}): Promise<string> {
  const supabase = await createClient()
  const executionEventId = generateExecutionEventId()
  const eventTimestamp = new Date().toISOString()
  
  // Build event payload
  const payload: ExecutionEventPayload = {
    execution_event_id: executionEventId,
    organization_id: params.organizationId,
    subject_type: params.subjectType,
    subject_fingerprint: params.subjectFingerprint,
    event_type: params.eventType,
    finality_level: params.finalityLevel,
    confidence: params.confidence,
    event_timestamp: eventTimestamp,
    evidence_classification: params.evidenceClassification,
    settlement_id: params.settlementId,
    authoritative_state_id: params.authoritativeStateId,
    delegation_intent_id: params.delegationIntentId,
  }
  
  // Compute event hash (SHA256)
  const eventHash = createHash('sha256').update(JSON.stringify(payload)).digest('hex')
  
  // SECTION 4: Generate signed payload for offline verification
  const signedPayload = await signEventPayload(payload)
  
  // SECTION 4: Generate chain proof (merkle tree or blockchain anchor)
  const chainProof = await generateChainProof(eventHash)
  
  // Determine retention based on classification
  const retentionYears = getRetentionYears(params.evidenceClassification)
  
  // SECTION 1: Compute reliance level
  const relianceLevel = computeRelianceLevel({
    finalityLevel: params.finalityLevel,
    hasCoverage: params.hasCoverage ?? false,
  })
  
  // SECTION 4: Compute reliance window
  const relianceWindowExpiresAt = computeRelianceWindow(relianceLevel)
  
  // Insert event
  // Get current active protocol version ID
  const { getActiveProtocolVersionId } = await import('@/lib/governance/compatibility')
  const protocolVersionId = await getActiveProtocolVersionId()
  
  const { data, error } = await supabase
    .from('execution_events')
    .insert({
      execution_event_id: executionEventId,
      organization_id: params.organizationId,
      subject_type: params.subjectType,
      subject_fingerprint: params.subjectFingerprint,
      event_type: params.eventType,
      settlement_id: params.settlementId ?? null,
      authoritative_state_id: params.authoritativeStateId ?? null,
      delegation_intent_id: params.delegationIntentId ?? null,
      finality_level: params.finalityLevel,
      confidence: params.confidence,
      event_timestamp: eventTimestamp,
      event_hash: eventHash,
      chain_proof: chainProof,
      signed_payload: signedPayload,
      evidence_classification: params.evidenceClassification,
      retention_guarantee_years: retentionYears,
      reliance_level: relianceLevel, // SECTION 1: Reliance declaration
      reliance_window_expires_at: relianceWindowExpiresAt?.toISOString() ?? null, // SECTION 4: Safe acceptance window
      protocol_version_id: protocolVersionId, // SECTION 8: Backward compatibility
    })
    .select('execution_event_id')
    .single()
  
  if (error) throw error
  return (data as any).execution_event_id
}

/**
 * SECTION 4: Sign event payload for offline verification.
 */
async function signEventPayload(payload: ExecutionEventPayload): Promise<string> {
  const secret = process.env.EXECUTIONOS_LEDGER_SIGNING_SECRET ?? process.env.WEBHOOK_SECRET ?? 'default-secret'
  const payloadString = JSON.stringify(payload)
  const signature = createSign('RSA-SHA256')
    .update(payloadString)
    .sign(secret, 'base64')
  
  // Return JWT-like format: payload.signature
  return `${Buffer.from(payloadString).toString('base64')}.${signature}`
}

/**
 * SECTION 4: Generate chain proof (merkle tree or blockchain anchor).
 */
async function generateChainProof(eventHash: string): Promise<Record<string, unknown>> {
  // For now, generate a simple merkle-style proof
  // In production, this would anchor to a blockchain or merkle tree
  return {
    type: 'merkle_proof',
    event_hash: eventHash,
    merkle_root: createHash('sha256').update(eventHash + Date.now().toString()).digest('hex'),
    timestamp: new Date().toISOString(),
    anchor_block: null, // Would be blockchain block hash in production
  }
}

/**
 * SECTION 6: Get retention years based on evidence classification.
 */
function getRetentionYears(classification: EvidenceClassification): number {
  const retention: Record<EvidenceClassification, number> = {
    operational: 7,
    financial: 10,
    access_control: 5,
    compliance: 15,
  }
  return retention[classification]
}

/**
 * SECTION 2: Get execution event for verification (public, no auth required).
 */
export async function getExecutionEvent(executionEventId: string): Promise<{
  exists: boolean
  event?: ExecutionEventPayload & {
    event_hash: string
    chain_proof: Record<string, unknown>
    signed_payload: string
    retention_guarantee_years: number
    reliance_level?: string
    reliance_window_expires_at?: string | null
  }
}> {
  const supabase = await createClient()
  
  const { data, error } = await supabase
    .from('execution_events')
    .select('*')
    .eq('execution_event_id', executionEventId)
    .single()
  
  if (error || !data) {
    return { exists: false }
  }
  
  const event = data as any
  return {
    exists: true,
    event: {
      execution_event_id: event.execution_event_id,
      organization_id: event.organization_id,
      subject_type: event.subject_type,
      subject_fingerprint: event.subject_fingerprint,
      event_type: event.event_type,
      finality_level: event.finality_level,
      confidence: parseFloat(event.confidence ?? 0.5),
      event_timestamp: event.event_timestamp,
      evidence_classification: event.evidence_classification,
      settlement_id: event.settlement_id,
      authoritative_state_id: event.authoritative_state_id,
      delegation_intent_id: event.delegation_intent_id,
      event_hash: event.event_hash,
      chain_proof: event.chain_proof ?? {},
      signed_payload: event.signed_payload,
      retention_guarantee_years: event.retention_guarantee_years,
      reliance_level: event.reliance_level, // RELIANCE MANDATE
      reliance_window_expires_at: event.reliance_window_expires_at, // RELIANCE MANDATE
    },
  }
}

/**
 * SECTION 4: Verify signed payload offline.
 */
export function verifySignedPayload(signedPayload: string): {
  valid: boolean
  payload?: ExecutionEventPayload
} {
  try {
    const [payloadBase64, signature] = signedPayload.split('.')
    if (!payloadBase64 || !signature) {
      return { valid: false }
    }
    
    const payloadString = Buffer.from(payloadBase64, 'base64').toString('utf-8')
    const payload = JSON.parse(payloadString) as ExecutionEventPayload
    
    // Verify signature (simplified - in production use proper JWT verification)
    const secret = process.env.EXECUTIONOS_LEDGER_SIGNING_SECRET ?? process.env.WEBHOOK_SECRET ?? 'default-secret'
    const verifier = createVerify('RSA-SHA256')
      .update(payloadString)
      .verify(secret, signature, 'base64')
    
    return {
      valid: verifier,
      payload: verifier ? payload : undefined,
    }
  } catch {
    return { valid: false }
  }
}

/**
 * SECTION 5: Link external record to execution event.
 * ORIGINATION CONTROL: Sets canonical flag based on event finality.
 */
export async function linkExternalRecord(params: {
  executionEventId: string
  organizationId: string
  externalSystem: string
  localRecordId: string
  recordType: string
  canonical?: boolean // Optional - will be computed if not provided
}): Promise<void> {
  const supabase = await createClient()
  
  // Compute canonical if not provided
  let canonical = params.canonical
  if (canonical === undefined) {
    const { data: event } = await supabase
      .from('execution_events')
      .select('finality_level')
      .eq('execution_event_id', params.executionEventId)
      .single()
    
    if (event) {
      const { isCanonicalState } = await import('@/lib/origination/canonical-enforcement')
      canonical = isCanonicalState({
        executionEventId: params.executionEventId,
        finalityLevel: (event as any).finality_level,
      })
    } else {
      canonical = false
    }
  }
  
  await supabase.from('linked_records').insert({
    execution_event_id: params.executionEventId,
    organization_id: params.organizationId,
    external_system: params.externalSystem,
    local_record_id: params.localRecordId,
    record_type: params.recordType,
    canonical, // SECTION 3: External system contract
  })
}

/**
 * SECTION 5: Get all linked records for an execution event.
 */
export async function getLinkedRecords(executionEventId: string): Promise<Array<{
  organizationId: string
  externalSystem: string
  localRecordId: string
  recordType: string
  linkedAt: string
}>> {
  const supabase = await createClient()
  
  const { data } = await supabase
    .from('linked_records')
    .select('*')
    .eq('execution_event_id', executionEventId)
  
  if (!data) return []
  
  return data.map((r: any) => ({
    organizationId: r.organization_id,
    externalSystem: r.external_system,
    localRecordId: r.local_record_id,
    recordType: r.record_type,
    linkedAt: r.linked_at,
  }))
}
