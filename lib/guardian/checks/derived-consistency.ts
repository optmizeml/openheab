/**
 * PROTOCOL GUARDIAN — CHECK 7: Derived State Consistency
 * Derived states must match authoritative state.
 * 
 * If mismatch: severity = critical
 */

import { createClient } from '@/lib/supabase/server'
import type { ProtocolCheckResult } from '../types'

export async function checkDerivedStateConsistency(): Promise<ProtocolCheckResult> {
  const supabase = await createClient()
  
  // Get all derived states
  const { data: derivedStates } = await supabase
    .from('derived_states')
    .select('id, subject_type, subject_fingerprint, derived_state, finality_level, organization_id')
  
  if (!derivedStates || derivedStates.length === 0) {
    return {
      name: 'derived_state_consistency',
      result: 'pass',
      severity: 'info',
      description: 'No derived states found to check',
    }
  }
  
  const violations: Array<{ type: string; id: string; description: string }> = []
  
  for (const derived of derivedStates) {
    const d = derived as any
    
    // Get latest authoritative state for this subject
    const { data: authState } = await supabase
      .from('authoritative_states')
      .select('id, state')
      .eq('subject_type', d.subject_type)
      .eq('subject_fingerprint', d.subject_fingerprint)
      .order('verified_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    
    if (!authState) {
      violations.push({
        type: 'derived_state',
        id: d.id,
        description: `Derived state ${d.id} has no authoritative state`,
      })
      continue
    }
    
    const authStateValue = (authState as any).state
    const derivedStateValue = d.derived_state
    
    // Check if they match
    if (authStateValue !== derivedStateValue) {
      violations.push({
        type: 'derived_state',
        id: d.id,
        description: `Derived state ${d.id} mismatch: derived="${derivedStateValue}" vs authoritative="${authStateValue}"`,
      })
    }
  }
  
  if (violations.length > 0) {
    return {
      name: 'derived_state_consistency',
      result: 'fail',
      severity: 'critical',
      affected_entities: violations,
      description: `Found ${violations.length} derived states that do not match authoritative state.`,
      details: {
        violation_count: violations.length,
      },
    }
  }
  
  return {
    name: 'derived_state_consistency',
    result: 'pass',
    severity: 'info',
    description: 'All derived states match authoritative state. Consistency maintained.',
  }
}
