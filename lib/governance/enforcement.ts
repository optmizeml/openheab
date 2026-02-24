/**
 * GOVERNANCE LOCK LAYER — Runtime Enforcement Middleware
 * Runs BEFORE authority and delegation endpoints.
 * Blocks operations violating constitutional rules.
 */

import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { buildDDLHeaders } from '@/lib/ddl/behavior-headers'
import { recordOperationalViolation } from '@/lib/invariants/violations'
import { setSystemProtocolMode } from '@/lib/guardian/mode'

/**
 * Check protocol state and apply restrictions.
 * Returns null if OK to proceed, or error response if blocked.
 */
export async function checkProtocolGovernance(): Promise<NextResponse | null> {
  const supabase = await createClient()
  
  // Get system protocol state
  const { data: state } = await supabase
    .from('system_protocol_state')
    .select('mode, current_version_id')
    .eq('id', 'singleton')
    .single()
  
  if (!state) {
    return null // State not initialized, allow
  }
  
  const mode = (state as any).mode
  
  // If frozen → return 503
  if (mode === 'frozen') {
    return NextResponse.json(
      {
        error: 'Protocol Governance: System frozen',
        message: 'ExecutionOS protocol is frozen. No operations allowed.',
      },
      {
        status: 503,
        headers: {
          'X-ExecutionOS-Protocol-Status': 'frozen',
          'X-ExecutionOS-Protocol-Change': 'frozen',
          ...buildDDLHeaders({ present: true }),
        },
      }
    )
  }
  
  // If pending_upgrade → add header
  if (mode === 'pending_upgrade') {
    // Get pending version info
    const { data: pendingVersion } = await supabase
      .from('protocol_versions')
      .select('version, created_at, activation_delay_hours')
      .in('status', ['proposed', 'pending_activation'])
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    
    if (pendingVersion) {
      const pv = pendingVersion as any
      const activationTime = new Date(
        new Date(pv.created_at).getTime() + pv.activation_delay_hours * 60 * 60 * 1000
      )
      
      return NextResponse.json(
        {
          warning: 'Protocol upgrade pending',
          pending_version: pv.version,
          activation_time: activationTime.toISOString(),
        },
        {
          status: 200,
          headers: {
            'X-ExecutionOS-Protocol-Change': 'pending',
            'X-ExecutionOS-Pending-Version': pv.version,
            'X-ExecutionOS-Activation-Time': activationTime.toISOString(),
            ...buildDDLHeaders({ present: true }),
          },
        }
      )
    }
  }
  
  return null // OK to proceed
}

/**
 * Validate operation against active constitutional rules.
 * If violation detected, record it and escalate.
 */
export async function validateConstitutionalCompliance(params: {
  operation: string
  details: Record<string, unknown>
}): Promise<{ valid: boolean; violation?: string }> {
  const supabase = await createClient()
  
  // Get active protocol version
  const { data: state } = await supabase
    .from('system_protocol_state')
    .select('current_version_id')
    .eq('id', 'singleton')
    .single()
  
  if (!state || !(state as any).current_version_id) {
    return { valid: true } // No active version, allow
  }
  
  // Get constitutional rules for active version
  const { data: rules } = await supabase
    .from('constitutional_rules')
    .select('rule_key, description')
    .eq('protected', true)
  
  // For now, basic validation
  // In production, this would check specific rule violations
  
  // Example: Check if operation violates finality rules
  if (params.operation === 'settlement_finality_downgrade') {
    await recordOperationalViolation({
      violationType: 'finality_downgrade_attempt',
      violationReason: `Operation ${params.operation} violates finality rules`,
      escalationLevel: 'blocked',
    })
    
    // Set guardian mode to unsafe
    await setSystemProtocolMode({
      mode: 'unsafe',
      reason: 'Constitutional violation detected',
    })
    
    return {
      valid: false,
      violation: 'finality_downgrade_forbidden',
    }
  }
  
  return { valid: true }
}
