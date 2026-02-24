/**
 * PROTOCOL GUARDIAN — CHECK 2: Finality Monotonicity
 * Settlement finality must only increase: soft → firm → irreversible
 * 
 * Scan settlement_records history.
 * If downgrade detected: severity = fatal
 */

import { createClient } from '@/lib/supabase/server'
import type { ProtocolCheckResult } from '../types'

const FINALITY_ORDER: Record<string, number> = {
  soft: 1,
  firm: 2,
  irreversible: 3,
}

export async function checkFinalityMonotonicity(): Promise<ProtocolCheckResult> {
  const supabase = await createClient()
  
  // Get all settlements ordered by subject and settled_at
  const { data: settlements } = await supabase
    .from('settlement_records')
    .select('id, subject_type, subject_fingerprint, finality_level, settled_at')
    .order('subject_type')
    .order('subject_fingerprint')
    .order('settled_at', { ascending: true })
  
  if (!settlements || settlements.length === 0) {
    return {
      name: 'finality_monotonicity',
      result: 'pass',
      severity: 'info',
      description: 'No settlements found to check',
    }
  }
  
  // Group by subject
  const subjectGroups = new Map<string, typeof settlements>()
  for (const settlement of settlements) {
    const key = `${(settlement as any).subject_type}:${(settlement as any).subject_fingerprint}`
    if (!subjectGroups.has(key)) {
      subjectGroups.set(key, [])
    }
    subjectGroups.get(key)!.push(settlement)
  }
  
  const violations: Array<{ type: string; id: string; description: string }> = []
  
  // Check each subject's settlement history for downgrades
  for (const [subjectKey, subjectSettlements] of subjectGroups.entries()) {
    if (subjectSettlements.length < 2) continue
    
    // Sort by settled_at
    subjectSettlements.sort((a, b) => {
      const timeA = new Date((a as any).settled_at).getTime()
      const timeB = new Date((b as any).settled_at).getTime()
      return timeA - timeB
    })
    
    let previousFinality: string | null = null
    
    for (const settlement of subjectSettlements) {
      const currentFinality = (settlement as any).finality_level
      
      if (previousFinality !== null) {
        const prevOrder = FINALITY_ORDER[previousFinality] ?? 0
        const currOrder = FINALITY_ORDER[currentFinality] ?? 0
        
        if (currOrder < prevOrder) {
          violations.push({
            type: 'settlement_record',
            id: (settlement as any).id,
            description: `Finality downgrade detected: ${previousFinality} → ${currentFinality} for subject ${subjectKey}`,
          })
        }
      }
      
      previousFinality = currentFinality
    }
  }
  
  if (violations.length > 0) {
    return {
      name: 'finality_monotonicity',
      result: 'fail',
      severity: 'fatal',
      affected_entities: violations,
      description: `Found ${violations.length} finality downgrade violations. Finality must only increase.`,
      details: {
        violation_count: violations.length,
        subjects_affected: violations.length,
      },
    }
  }
  
  return {
    name: 'finality_monotonicity',
    result: 'pass',
    severity: 'info',
    description: 'No finality downgrades detected. Finality monotonicity maintained.',
  }
}
