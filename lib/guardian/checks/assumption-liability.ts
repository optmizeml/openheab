/**
 * PROTOCOL GUARDIAN — CHECK 5: Assumption Liability Guarantee
 * If assumed_state = true:
 * One MUST exist: coverage, remediation binding, liability binding
 * 
 * Else: severity = fatal
 */

import { createClient } from '@/lib/supabase/server'
import type { ProtocolCheckResult } from '../types'

export async function checkAssumptionLiabilityGuarantee(): Promise<ProtocolCheckResult> {
  const supabase = await createClient()
  
  // Find all states with assumed_state = true
  // Check derived_states where assumed_state = true
  const { data: assumedStates } = await supabase
    .from('derived_states')
    .select('id, subject_type, subject_fingerprint, assumed_state, organization_id')
    .eq('assumed_state', true)
  
  if (!assumedStates || assumedStates.length === 0) {
    return {
      name: 'assumption_liability_guarantee',
      result: 'pass',
      severity: 'info',
      description: 'No assumed states found to check',
    }
  }
  
  const violations: Array<{ type: string; id: string; description: string }> = []
  
  for (const state of assumedStates) {
    const s = state as any
    const orgId = s.organization_id
    
    if (!orgId) {
      violations.push({
        type: 'derived_state',
        id: s.id,
        description: `Assumed state ${s.id} has no organization_id`,
      })
      continue
    }
    
    // Check for coverage
    const { data: coverage } = await supabase
      .from('liability_coverages')
      .select('id')
      .eq('organization_id', orgId)
      .eq('active', true)
      .or('expires_at.is.null,expires_at.gt.' + new Date().toISOString())
      .limit(1)
      .maybeSingle()
    
    // Check for assumption liability binding
    const { data: binding } = await supabase
      .from('assumption_liability_bindings')
      .select('id')
      .eq('organization_id', orgId)
      .limit(1)
      .maybeSingle()
    
    // Check for remediation binding (if table exists)
    // For now, we'll check if there's any remediation capability
    
    if (!coverage && !binding) {
      violations.push({
        type: 'derived_state',
        id: s.id,
        description: `Assumed state ${s.id} has no coverage or liability binding. Organization ${orgId} has no protection.`,
      })
    }
  }
  
  // Also check execution_events with assumed_state implications
  // Get execution events with irreversible finality (which implies assumed_state)
  const { data: irreversibleEvents } = await supabase
    .from('execution_events')
    .select('execution_event_id, organization_id, finality_level')
    .eq('finality_level', 'irreversible')
  
  if (irreversibleEvents) {
    for (const event of irreversibleEvents) {
      const e = event as any
      const orgId = e.organization_id
      
      if (!orgId) continue
      
      // Check for coverage or binding
      const { data: coverage } = await supabase
        .from('liability_coverages')
        .select('id')
        .eq('organization_id', orgId)
        .eq('active', true)
        .or('expires_at.is.null,expires_at.gt.' + new Date().toISOString())
        .limit(1)
        .maybeSingle()
      
      const { data: binding } = await supabase
        .from('assumption_liability_bindings')
        .select('id')
        .eq('organization_id', orgId)
        .limit(1)
        .maybeSingle()
      
      if (!coverage && !binding) {
        violations.push({
          type: 'execution_event',
          id: e.execution_event_id,
          description: `Irreversible event ${e.execution_event_id} implies assumed_state but organization ${orgId} has no coverage or binding`,
        })
      }
    }
  }
  
  if (violations.length > 0) {
    return {
      name: 'assumption_liability_guarantee',
      result: 'fail',
      severity: 'fatal',
      affected_entities: violations,
      description: `Found ${violations.length} assumed states without liability guarantee. Assumed states require coverage or binding.`,
      details: {
        violation_count: violations.length,
      },
    }
  }
  
  return {
    name: 'assumption_liability_guarantee',
    result: 'pass',
    severity: 'info',
    description: 'All assumed states have liability guarantees (coverage or binding).',
  }
}
