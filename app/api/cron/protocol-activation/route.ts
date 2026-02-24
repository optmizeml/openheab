/**
 * GOVERNANCE LOCK LAYER — Activation Delay Enforcement
 * Cron endpoint to activate proposed protocol versions after delay window.
 * 
 * GET /api/cron/protocol-activation
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getSystemProtocolMode } from '@/lib/guardian/mode'
import { computeConstitutionalHash } from '@/lib/governance/constitution-hash'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const

export async function GET(request: NextRequest) {
  try {
    // Verify cron secret (if configured)
    const authHeader = request.headers.get('authorization')
    const cronSecret = process.env.CRON_SECRET
    
    if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    
    const supabase = await createClient()
    const now = new Date()
    
    // Get proposed versions waiting for activation
    const { data: proposedVersions } = await supabase
      .from('protocol_versions')
      .select('*')
      .in('status', ['proposed', 'pending_activation'])
      .order('created_at', { ascending: true })
    
    if (!proposedVersions || proposedVersions.length === 0) {
      return NextResponse.json({
        success: true,
        message: 'No pending protocol versions',
      })
    }
    
    const activated: string[] = []
    const skipped: string[] = []
    
    for (const version of proposedVersions) {
      const v = version as any
      const created = new Date(v.created_at)
      const delayMs = v.activation_delay_hours * 60 * 60 * 1000
      const activationTime = new Date(created.getTime() + delayMs)
      
      // Check if delay window has passed
      if (now < activationTime) {
        continue // Not ready yet
      }
      
      // Verify constitutional hash hasn't changed during delay
      const currentHash = await computeConstitutionalHash()
      if (currentHash !== v.constitutional_hash) {
        // Hash changed → restart delay
        await supabase
          .from('protocol_versions')
          .update({
            created_at: new Date().toISOString(), // Reset delay
            notes: `${v.notes || ''}\n[${now.toISOString()}] Delay restarted: constitutional hash changed`,
          })
          .eq('id', v.id)
        
        skipped.push(`${v.version} (hash changed, delay restarted)`)
        continue
      }
      
      // Check guardian status
      const { mode } = await getSystemProtocolMode()
      if (mode === 'halted') {
        skipped.push(`${v.version} (system halted)`)
        continue
      }
      
      // Check if version was rejected
      if (v.status === 'rejected') {
        skipped.push(`${v.version} (rejected)`)
        continue
      }
      
      // Activate version
      await supabase
        .from('protocol_versions')
        .update({
          status: 'active',
          activated_at: now.toISOString(),
        })
        .eq('id', v.id)
      
      // Supersede previous active version
      await supabase
        .from('protocol_versions')
        .update({ status: 'superseded' })
        .eq('status', 'active')
        .neq('id', v.id)
      
      // Update system protocol state
      await supabase
        .from('system_protocol_state')
        .update({
          current_version_id: v.id,
          mode: 'normal',
          last_checked: now.toISOString(),
        })
        .eq('id', 'singleton')
      
      activated.push(v.version)
    }
    
    return NextResponse.json({
      success: true,
      activated,
      skipped,
      message: activated.length > 0 ? `Activated ${activated.length} version(s)` : 'No versions ready for activation',
    })
  } catch (e) {
    console.error('[Protocol Activation] Cron failed:', e)
    return NextResponse.json(
      {
        error: 'Protocol activation cron failed',
        message: (e as Error).message,
      },
      { status: 500 }
    )
  }
}
