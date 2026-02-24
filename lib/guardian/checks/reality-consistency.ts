/**
 * PROTOCOL GUARDIAN — CHECK 1: Reality Consistency
 * Goal: No canonical subject can have conflicting truths.
 * 
 * Detect: Same subject_type + subject_fingerprint
 * WHERE canonical = true
 * AND overlapping time window
 * AND different state values
 * 
 * If found: severity = fatal
 */

import { createClient } from '@/lib/supabase/server'
import type { ProtocolCheckResult } from '../types'

export async function checkRealityConsistency(): Promise<ProtocolCheckResult> {
  const supabase = await createClient()
  
  // Query for canonical states with same subject but different state values
  // Check execution_events with canonical=true (firm+ finality) and same subject
  const { data: events } = await supabase
    .from('execution_events')
    .select('execution_event_id, subject_type, subject_fingerprint, finality_level, event_timestamp, organization_id, authoritative_state_id')
    .in('finality_level', ['firm', 'irreversible']) // Canonical events
    .order('event_timestamp', { ascending: true })
  
  if (!events || events.length === 0) {
    return {
      name: 'reality_consistency',
      result: 'pass',
      severity: 'info',
      description: 'No canonical events found to check',
    }
  }
  
  // Group by subject
  const subjectGroups = new Map<string, typeof events>()
  for (const event of events) {
    const key = `${(event as any).subject_type}:${(event as any).subject_fingerprint}`
    if (!subjectGroups.has(key)) {
      subjectGroups.set(key, [])
    }
    subjectGroups.get(key)!.push(event)
  }
  
  const conflicts: Array<{ type: string; id: string; description: string }> = []
  
  // Check each subject group for conflicts
  for (const [subjectKey, subjectEvents] of subjectGroups.entries()) {
    if (subjectEvents.length < 2) continue
    
    // Get authoritative states for these events to check state values
    for (let i = 0; i < subjectEvents.length; i++) {
      for (let j = i + 1; j < subjectEvents.length; j++) {
        const event1 = subjectEvents[i] as any
        const event2 = subjectEvents[j] as any
        
        // Get authoritative states for these events
        const { data: state1 } = await supabase
          .from('authoritative_states')
          .select('id, state')
          .eq('id', event1.authoritative_state_id)
          .single()
        
        const { data: state2 } = await supabase
          .from('authoritative_states')
          .select('id, state')
          .eq('id', event2.authoritative_state_id)
          .single()
        
        if (state1 && state2 && (state1 as any).state !== (state2 as any).state) {
          // Check if time windows overlap (within 24 hours for now)
          const time1 = new Date(event1.event_timestamp).getTime()
          const time2 = new Date(event2.event_timestamp).getTime()
          const diffHours = Math.abs(time1 - time2) / (1000 * 60 * 60)
          
          if (diffHours < 24) {
            conflicts.push({
              type: 'execution_event',
              id: event1.execution_event_id,
              description: `Conflicting canonical state: ${(state1 as any).state} vs ${(state2 as any).state} for subject ${subjectKey}`,
            })
          }
        }
      }
    }
  }
  
  if (conflicts.length > 0) {
    return {
      name: 'reality_consistency',
      result: 'fail',
      severity: 'fatal',
      affected_entities: conflicts,
      description: `Found ${conflicts.length} canonical state conflicts. Same subject has different canonical truths.`,
      details: {
        conflict_count: conflicts.length,
        subjects_affected: subjectGroups.size,
      },
    }
  }
  
  return {
    name: 'reality_consistency',
    result: 'pass',
    severity: 'info',
    description: 'No canonical state conflicts detected',
  }
}
