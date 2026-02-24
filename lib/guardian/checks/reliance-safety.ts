/**
 * PROTOCOL GUARDIAN — CHECK 6: Reliance Safety
 * must_rely events cannot later contradict.
 * 
 * Find: execution_events where reliance_level = must_rely
 * AND authoritative state later becomes invalid
 * 
 * If exists: severity = fatal
 */

import { createClient } from '@/lib/supabase/server'
import type { ProtocolCheckResult } from '../types'

export async function checkRelianceSafety(): Promise<ProtocolCheckResult> {
  const supabase = await createClient()
  
  // Get all execution_events with must_rely
  const { data: mustRelyEvents } = await supabase
    .from('execution_events')
    .select('execution_event_id, subject_type, subject_fingerprint, reliance_level, authoritative_state_id, event_timestamp')
    .eq('reliance_level', 'must_rely')
  
  if (!mustRelyEvents || mustRelyEvents.length === 0) {
    return {
      name: 'reliance_safety',
      result: 'pass',
      severity: 'info',
      description: 'No must_rely events found to check',
    }
  }
  
  const violations: Array<{ type: string; id: string; description: string }> = []
  
  for (const event of mustRelyEvents) {
    const e = event as any
    
    if (!e.authoritative_state_id) continue
    
    // Get the authoritative state
    const { data: authState } = await supabase
      .from('authoritative_states')
      .select('id, state, verified_at, confidence')
      .eq('id', e.authoritative_state_id)
      .single()
    
    if (!authState) {
      violations.push({
        type: 'execution_event',
        id: e.execution_event_id,
        description: `must_rely event ${e.execution_event_id} references missing authoritative state`,
      })
      continue
    }
    
    // Check if there's a later authoritative state that contradicts
    const { data: laterStates } = await supabase
      .from('authoritative_states')
      .select('id, state, verified_at')
      .eq('subject_type', e.subject_type)
      .eq('subject_fingerprint', e.subject_fingerprint)
      .gt('verified_at', e.event_timestamp)
      .order('verified_at', { ascending: false })
    
    if (laterStates && laterStates.length > 0) {
      const originalState = (authState as any).state
      
      for (const laterState of laterStates) {
        const ls = laterState as any
        
        // Check if state contradicts (different value)
        if (ls.state !== originalState) {
          // Check if later state is also canonical (firm+)
          const { data: laterSettlement } = await supabase
            .from('settlement_records')
            .select('finality_level')
            .eq('subject_type', e.subject_type)
            .eq('subject_fingerprint', e.subject_fingerprint)
            .eq('settlement_status', 'settled')
            .in('finality_level', ['firm', 'irreversible'])
            .order('settled_at', { ascending: false })
            .limit(1)
            .maybeSingle()
          
          if (laterSettlement) {
            violations.push({
              type: 'execution_event',
              id: e.execution_event_id,
              description: `must_rely event ${e.execution_event_id} contradicted by later canonical state change: ${originalState} → ${ls.state}`,
            })
            break
          }
        }
      }
    }
    
    // Also check if confidence dropped below threshold
    const confidence = parseFloat((authState as any).confidence ?? 0)
    if (confidence < 0.8) {
      violations.push({
        type: 'execution_event',
        id: e.execution_event_id,
        description: `must_rely event ${e.execution_event_id} has low confidence (${confidence})`,
      })
    }
  }
  
  if (violations.length > 0) {
    return {
      name: 'reliance_safety',
      result: 'fail',
      severity: 'fatal',
      affected_entities: violations,
      description: `Found ${violations.length} must_rely events that were contradicted or invalidated.`,
      details: {
        violation_count: violations.length,
      },
    }
  }
  
  return {
    name: 'reliance_safety',
    result: 'pass',
    severity: 'info',
    description: 'All must_rely events remain valid. No contradictions detected.',
  }
}
