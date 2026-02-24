/**
 * GOVERNANCE LOCK LAYER — Backward Compatibility Protection
 * Ensures settlements, events, and ledger entries created under old versions remain valid.
 */

import { createClient } from '@/lib/supabase/server'

/**
 * Get protocol version for a record.
 * Returns version_id if exists, or null if created before versioning.
 */
export async function getRecordProtocolVersion(params: {
  table: 'settlement_records' | 'execution_events' | 'evidence_ledger'
  recordId: string
}): Promise<string | null> {
  const supabase = await createClient()
  
  const { data } = await supabase
    .from(params.table)
    .select('protocol_version_id')
    .eq('id', params.recordId)
    .single()
  
  return (data as any)?.protocol_version_id ?? null
}

/**
 * Get protocol version details.
 */
export async function getProtocolVersion(versionId: string): Promise<{
  version: string
  constitutional_hash: string
  activated_at: string
} | null> {
  const supabase = await createClient()
  
  const { data } = await supabase
    .from('protocol_versions')
    .select('version, constitutional_hash, activated_at')
    .eq('id', versionId)
    .single()
  
  return data as any
}

/**
 * Store protocol version ID in a record.
 * Called when creating settlements, events, or ledger entries.
 */
export async function setRecordProtocolVersion(params: {
  table: 'settlement_records' | 'execution_events' | 'evidence_ledger'
  recordId: string
  versionId: string | null
}): Promise<void> {
  const supabase = await createClient()
  
  await supabase
    .from(params.table)
    .update({ protocol_version_id: params.versionId })
    .eq('id', params.recordId)
}

/**
 * Get current active protocol version ID.
 */
export async function getActiveProtocolVersionId(): Promise<string | null> {
  const supabase = await createClient()
  
  const { data: state } = await supabase
    .from('system_protocol_state')
    .select('current_version_id')
    .eq('id', 'singleton')
    .single()
  
  return (state as any)?.current_version_id ?? null
}

/**
 * Verify record is valid under its protocol version.
 * For backward compatibility, records created under old versions remain valid.
 */
export async function verifyRecordCompatibility(params: {
  table: 'settlement_records' | 'execution_events' | 'evidence_ledger'
  recordId: string
}): Promise<{ valid: boolean; reason?: string }> {
  const versionId = await getRecordProtocolVersion(params)
  
  if (!versionId) {
    // Record created before versioning - always valid
    return { valid: true }
  }
  
  // Check if version still exists and is valid
  const version = await getProtocolVersion(versionId)
  
  if (!version) {
    return {
      valid: false,
      reason: 'Protocol version not found',
    }
  }
  
  // Version exists - record is valid
  // In production, could add additional validation based on version rules
  return { valid: true }
}
