/**
 * GOVERNANCE LOCK LAYER — Upgrade Proposal Flow
 * Propose protocol upgrades with delay windows.
 */

import { createClient } from '@/lib/supabase/server'
import { computeConstitutionalHash, getActiveProtocolHash } from './constitution-hash'

export interface ProposeUpgradeParams {
  version: string // Semver format
  notes: string
  proposedBy: string
  activationDelayHours?: number // Default 72
}

export interface UpgradeProposalResult {
  success: boolean
  version: string
  status: 'auto_activated' | 'proposed' | 'rejected'
  constitutional_hash: string
  activation_delay_hours: number
  activation_time?: string
  reason?: string
}

/**
 * Propose a protocol upgrade.
 * 
 * Flow:
 * 1. Compute new constitutional hash
 * 2. Compare to current active version
 * 3. If identical → auto activate
 * 4. If different → create version status = proposed
 * 5. Set activation_delay_hours = 72 (or custom)
 * 6. Set system mode = pending_upgrade
 */
export async function proposeProtocolUpgrade(params: ProposeUpgradeParams): Promise<UpgradeProposalResult> {
  const supabase = await createClient()
  
  // Compute new constitutional hash
  const newHash = await computeConstitutionalHash()
  
  // Get current active hash
  const activeHash = await getActiveProtocolHash()
  
  // Check if version already exists
  const { data: existing } = await supabase
    .from('protocol_versions')
    .select('id, status')
    .eq('version', params.version)
    .single()
  
  if (existing) {
    return {
      success: false,
      version: params.version,
      status: 'rejected',
      constitutional_hash: newHash,
      activation_delay_hours: params.activationDelayHours ?? 72,
      reason: 'Version already exists',
    }
  }
  
  // If hash is identical → auto activate
  if (activeHash === newHash) {
    // Create version with active status
    const { data: version } = await supabase
      .from('protocol_versions')
      .insert({
        version: params.version,
        constitutional_hash: newHash,
        status: 'active',
        activated_at: new Date().toISOString(),
        activation_delay_hours: 0,
        proposed_by: params.proposedBy,
        notes: params.notes,
      })
      .select('id')
      .single()
    
    if (version) {
      // Update system protocol state
      await supabase
        .from('system_protocol_state')
        .update({
          current_version_id: (version as any).id,
          mode: 'normal',
          last_checked: new Date().toISOString(),
        })
        .eq('id', 'singleton')
      
      // Supersede previous active version
      await supabase
        .from('protocol_versions')
        .update({ status: 'superseded' })
        .eq('status', 'active')
        .neq('id', (version as any).id)
      
      return {
        success: true,
        version: params.version,
        status: 'auto_activated',
        constitutional_hash: newHash,
        activation_delay_hours: 0,
        activation_time: new Date().toISOString(),
      }
    }
  }
  
  // Hash is different → create proposed version
  const delayHours = params.activationDelayHours ?? 72
  const activationTime = new Date(Date.now() + delayHours * 60 * 60 * 1000).toISOString()
  
  const { data: version } = await supabase
    .from('protocol_versions')
    .insert({
      version: params.version,
      constitutional_hash: newHash,
      status: 'proposed',
      activation_delay_hours: delayHours,
      proposed_by: params.proposedBy,
      notes: params.notes,
    })
    .select('id')
    .single()
  
  if (!version) {
    return {
      success: false,
      version: params.version,
      status: 'rejected',
      constitutional_hash: newHash,
      activation_delay_hours: delayHours,
      reason: 'Failed to create version record',
    }
  }
  
  // Update system protocol state to pending_upgrade
  await supabase
    .from('system_protocol_state')
    .update({
      mode: 'pending_upgrade',
      last_checked: new Date().toISOString(),
    })
    .eq('id', 'singleton')
  
  return {
    success: true,
    version: params.version,
    status: 'proposed',
    constitutional_hash: newHash,
    activation_delay_hours: delayHours,
    activation_time: activationTime,
  }
}
