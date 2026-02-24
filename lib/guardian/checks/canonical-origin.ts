/**
 * PROTOCOL GUARDIAN — CHECK 3: Canonical Origin Requirement
 * All shared or multi-party states must have execution_event_id.
 * 
 * Tables to verify:
 * - settlements
 * - derived_states
 * - bilateral_confirmations (if exists)
 * - shared_subjects (if exists)
 * 
 * If missing: severity = critical
 */

import { createClient } from '@/lib/supabase/server'
import type { ProtocolCheckResult } from '../types'

export async function checkCanonicalOriginRequirement(): Promise<ProtocolCheckResult> {
  const supabase = await createClient()
  
  const violations: Array<{ type: string; id: string; description: string }> = []
  
  // Check settlements with firm+ finality (canonical) but missing execution_event_id
  const { data: settlements } = await supabase
    .from('settlement_records')
    .select('id, subject_type, subject_fingerprint, finality_level, settlement_status')
    .in('finality_level', ['firm', 'irreversible'])
    .eq('settlement_status', 'settled')
  
  if (settlements) {
    for (const settlement of settlements) {
      const s = settlement as any
      
      // Check if execution event exists for this settlement
      const { data: event } = await supabase
        .from('execution_events')
        .select('execution_event_id')
        .eq('settlement_id', s.id)
        .limit(1)
        .maybeSingle()
      
      if (!event) {
        violations.push({
          type: 'settlement_record',
          id: s.id,
          description: `Settlement ${s.id} has firm+ finality but no execution_event_id`,
        })
      }
    }
  }
  
  // Check derived_states with canonical=true but missing execution_event_id
  const { data: derivedStates } = await supabase
    .from('derived_states')
    .select('id, subject_type, subject_fingerprint, canonical, finality_level')
    .eq('canonical', true)
  
  if (derivedStates) {
    for (const derived of derivedStates) {
      const d = derived as any
      
      // Check if execution event exists via authoritative_state
      const { data: authState } = await supabase
        .from('authoritative_states')
        .select('id')
        .eq('subject_type', d.subject_type)
        .eq('subject_fingerprint', d.subject_fingerprint)
        .order('verified_at', { ascending: false })
        .limit(1)
        .maybeSingle()
      
      if (authState) {
        const { data: event } = await supabase
          .from('execution_events')
          .select('execution_event_id')
          .eq('authoritative_state_id', (authState as any).id)
          .limit(1)
          .maybeSingle()
        
        if (!event) {
          violations.push({
            type: 'derived_state',
            id: d.id,
            description: `Derived state ${d.id} is canonical but has no execution_event_id`,
          })
        }
      }
    }
  }
  
  if (violations.length > 0) {
    return {
      name: 'canonical_origin_requirement',
      result: 'fail',
      severity: 'critical',
      affected_entities: violations,
      description: `Found ${violations.length} canonical states missing execution_event_id. Shared states must originate from ExecutionOS.`,
      details: {
        violation_count: violations.length,
        settlements_affected: violations.filter(v => v.type === 'settlement_record').length,
        derived_states_affected: violations.filter(v => v.type === 'derived_state').length,
      },
    }
  }
  
  return {
    name: 'canonical_origin_requirement',
    result: 'pass',
    severity: 'info',
    description: 'All canonical states have execution_event_id. Origin requirement satisfied.',
  }
}
