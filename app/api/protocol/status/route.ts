/**
 * GOVERNANCE LOCK LAYER — Public Protocol Status
 * GET /api/protocol/status
 * Returns current protocol version, pending upgrades, and constitutional changes.
 * No authentication required - public visibility for integrators.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { computeConstitutionalHash, getActiveProtocolHash } from '@/lib/governance/constitution-hash'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EVIDENCE_INFRA' as const

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient()
    
    // Get system protocol state
    const { data: state } = await supabase
      .from('system_protocol_state')
      .select('current_version_id, mode, last_checked')
      .eq('id', 'singleton')
      .single()
    
    let currentVersion: any = null
    let pendingVersion: any = null
    
    if (state && (state as any).current_version_id) {
      const { data: version } = await supabase
        .from('protocol_versions')
        .select('version, constitutional_hash, activated_at')
        .eq('id', (state as any).current_version_id)
        .single()
      
      currentVersion = version
    }
    
    // Get pending version
    const { data: pending } = await supabase
      .from('protocol_versions')
      .select('version, constitutional_hash, created_at, activation_delay_hours, notes')
      .in('status', ['proposed', 'pending_activation'])
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    
    pendingVersion = pending
    
    // Compute current hash
    const currentHash = await computeConstitutionalHash()
    const activeHash = await getActiveProtocolHash()
    
    // Determine if constitutional change is pending
    const constitutionalChange = pendingVersion && pendingVersion.constitutional_hash !== activeHash
    
    // Calculate activation time if pending
    let activationTime: string | null = null
    if (pendingVersion) {
      const created = new Date((pendingVersion as any).created_at)
      const delayMs = (pendingVersion as any).activation_delay_hours * 60 * 60 * 1000
      activationTime = new Date(created.getTime() + delayMs).toISOString()
    }
    
    // Get affected rules (compare hashes)
    const affectedRules: string[] = []
    if (constitutionalChange && pendingVersion) {
      // In production, would compare rule-by-rule
      // For now, indicate change detected
      affectedRules.push('Constitutional hash changed - all rules may be affected')
    }
    
    return NextResponse.json({
      current_version: currentVersion ? (currentVersion as any).version : null,
      current_hash: activeHash,
      computed_hash: currentHash,
      pending_version: pendingVersion ? (pendingVersion as any).version : null,
      activation_time: activationTime,
      constitutional_change: constitutionalChange,
      affected_rules: affectedRules,
      system_mode: state ? (state as any).mode : 'normal',
      last_checked: state ? (state as any).last_checked : null,
    })
  } catch (e) {
    console.error('[Protocol Status] Failed:', e)
    return NextResponse.json(
      {
        error: 'Protocol status query failed',
        message: (e as Error).message,
      },
      { status: 500 }
    )
  }
}
