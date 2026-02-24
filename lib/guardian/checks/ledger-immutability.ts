/**
 * PROTOCOL GUARDIAN — CHECK 8: Ledger Immutability
 * Verify evidence ledger chain integrity.
 * 
 * Run verifyLedgerChain on recent entries.
 * If hash mismatch OR signature invalid: severity = fatal
 */

import { createClient } from '@/lib/supabase/server'
import { verifyLedgerChain } from '@/lib/rrl/evidence-ledger'
import type { ProtocolCheckResult } from '../types'

export async function checkLedgerImmutability(): Promise<ProtocolCheckResult> {
  const supabase = await createClient()
  
  // Get recent ledger entries (last 100)
  const { data: entries } = await supabase
    .from('evidence_ledger')
    .select('id')
    .order('created_at', { ascending: false })
    .limit(100)
  
  if (!entries || entries.length === 0) {
    return {
      name: 'ledger_immutability',
      result: 'pass',
      severity: 'info',
      description: 'No ledger entries found to check',
    }
  }
  
  const violations: Array<{ type: string; id: string; description: string }> = []
  
  // Verify each entry's chain integrity
  for (const entry of entries) {
    const e = entry as any
    const verification = await verifyLedgerChain(e.id)
    
    if (!verification.valid) {
      const reasons: string[] = []
      if (!verification.hashIntegrity) reasons.push('hash mismatch')
      if (!verification.chainValid) reasons.push('chain broken')
      if (!verification.signatureValid) reasons.push('signature invalid')
      
      violations.push({
        type: 'evidence_ledger',
        id: e.id,
        description: `Ledger entry ${e.id} failed integrity check: ${reasons.join(', ')}`,
      })
    }
  }
  
  if (violations.length > 0) {
    return {
      name: 'ledger_immutability',
      result: 'fail',
      severity: 'fatal',
      affected_entities: violations,
      description: `Found ${violations.length} ledger entries with integrity violations. Evidence ledger is compromised.`,
      details: {
        violation_count: violations.length,
        entries_checked: entries.length,
      },
    }
  }
  
  return {
    name: 'ledger_immutability',
    result: 'pass',
    severity: 'info',
    description: `All ${entries.length} checked ledger entries have valid chain integrity.`,
  }
}
