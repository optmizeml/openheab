/**
 * PROTOCOL GUARDIAN — CHECK 4: Verification Independence
 * All irreversible finality must have ≥2 independent verification classes.
 * 
 * Use: verification_reports, verification_sources
 * If class_count < 2: severity = critical
 */

import { createClient } from '@/lib/supabase/server'
import type { ProtocolCheckResult } from '../types'

export async function checkVerificationIndependence(): Promise<ProtocolCheckResult> {
  const supabase = await createClient()
  
  // Get all irreversible settlements
  const { data: settlements } = await supabase
    .from('settlement_records')
    .select('id, subject_type, subject_fingerprint, finality_level')
    .eq('finality_level', 'irreversible')
    .eq('settlement_status', 'settled')
  
  if (!settlements || settlements.length === 0) {
    return {
      name: 'verification_independence',
      result: 'pass',
      severity: 'info',
      description: 'No irreversible settlements found to check',
    }
  }
  
  const violations: Array<{ type: string; id: string; description: string }> = []
  
  for (const settlement of settlements) {
    const s = settlement as any
    
    // Get authoritative state for this settlement
    const { data: authState } = await supabase
      .from('authoritative_states')
      .select('id')
      .eq('subject_type', s.subject_type)
      .eq('subject_fingerprint', s.subject_fingerprint)
      .order('verified_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    
    if (!authState) continue
    
    // Count distinct verification classes
    const { data: verifications } = await supabase
      .from('verification_reports')
      .select('verification_class')
      .eq('authoritative_state_id', (authState as any).id)
    
    if (!verifications || verifications.length === 0) {
      violations.push({
        type: 'settlement_record',
        id: s.id,
        description: `Irreversible settlement ${s.id} has no verification reports`,
      })
      continue
    }
    
    // Count distinct verification classes
    const classes = new Set(
      verifications.map((v: any) => v.verification_class).filter(Boolean)
    )
    
    if (classes.size < 2) {
      violations.push({
        type: 'settlement_record',
        id: s.id,
        description: `Irreversible settlement ${s.id} has only ${classes.size} verification class(es). Requires ≥2.`,
      })
    }
  }
  
  if (violations.length > 0) {
    return {
      name: 'verification_independence',
      result: 'fail',
      severity: 'critical',
      affected_entities: violations,
      description: `Found ${violations.length} irreversible settlements with insufficient verification independence.`,
      details: {
        violation_count: violations.length,
        required_classes: 2,
      },
    }
  }
  
  return {
    name: 'verification_independence',
    result: 'pass',
    severity: 'info',
    description: 'All irreversible settlements have ≥2 independent verification classes.',
  }
}
