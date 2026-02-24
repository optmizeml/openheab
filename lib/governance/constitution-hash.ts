/**
 * GOVERNANCE LOCK LAYER — Constitutional Rule Hashing
 * Hash semantic rule definitions, not source files.
 * Ensures constitutional guarantees cannot change silently.
 */

import { createHash } from 'crypto'
import { createClient } from '@/lib/supabase/server'

/**
 * Canonical rule definitions.
 * These represent the semantic meaning of constitutional guarantees.
 * Changes to these rules require upgrade proposals and delay windows.
 */
export interface ConstitutionalRules {
  finality_rules: {
    allowed_transitions: string[]
    forbidden_transitions: string[]
    description: string
  }
  reliance_rules: {
    soft_finality: string
    firm_finality: string
    irreversible_coverage: string
    description: string
  }
  assumption_rules: {
    condition: string
    requirement: string
    liability_guarantee: string
    description: string
  }
  canonical_origin_rules: {
    requirement: string
    condition: string
    description: string
  }
  ledger_rules: {
    immutability: string
    chain_requirement: string
    description: string
  }
  derived_state_rules: {
    authority: string
    correction_direction: string
    description: string
  }
  skip_execution_rules: {
    header: string
    meaning: string
    violation: string
    description: string
  }
  authority_stage_rules: {
    stages: string[]
    progression: string
    description: string
  }
}

/**
 * Get canonical constitutional rules.
 * These define the immutable semantics of ExecutionOS.
 */
function getCanonicalRules(): ConstitutionalRules {
  return {
    finality_rules: {
      allowed_transitions: ['soft → firm', 'firm → irreversible', 'soft → irreversible'],
      forbidden_transitions: ['firm → soft', 'irreversible → firm', 'irreversible → soft'],
      description: 'Finality may only increase: soft → firm → irreversible. Never backwards.',
    },
    reliance_rules: {
      soft_finality: 'advisory',
      firm_finality: 'safe_to_rely',
      irreversible_coverage: 'must_rely',
      description: 'Reliance levels: soft → advisory, firm → safe_to_rely, irreversible + coverage → must_rely',
    },
    assumption_rules: {
      condition: 'irreversible settlement exists',
      requirement: 'assumed_state = true',
      liability_guarantee: 'coverage OR liability binding required',
      description: 'assumed_state = true only when irreversible settlement exists. Requires liability guarantee.',
    },
    canonical_origin_rules: {
      requirement: 'execution_event_id exists',
      condition: 'finality ≥ firm',
      description: 'Shared operational facts require execution_event_id + finality ≥ firm',
    },
    ledger_rules: {
      immutability: 'append-only',
      chain_requirement: 'hash chain must be valid',
      description: 'Evidence ledger is append-only. Hash chain must be valid.',
    },
    derived_state_rules: {
      authority: 'ExecutionOS is authoritative',
      correction_direction: 'ExecutionOS corrects external systems',
      description: 'Derived states must match authoritative state. ExecutionOS corrects divergences.',
    },
    skip_execution_rules: {
      header: 'X-ExecutionOS-Skip-Execution: true',
      meaning: 'external systems must not execute',
      violation: 'counterfactual_execution',
      description: 'X-ExecutionOS-Skip-Execution: true means external systems must not execute',
    },
    authority_stage_rules: {
      stages: ['advisory', 'blocking', 'native'],
      progression: 'advisory → blocking → native',
      description: 'Authority stages: advisory → blocking → native. Cannot skip stages.',
    },
  }
}

/**
 * Compute constitutional hash from semantic rules.
 * This hash changes only when constitutional guarantees change.
 */
export async function computeConstitutionalHash(): Promise<string> {
  const rules = getCanonicalRules()
  
  // Get protected rules from database (may have been updated)
  const supabase = await createClient()
  const { data: dbRules } = await supabase
    .from('constitutional_rules')
    .select('rule_key, hash, protected')
    .eq('protected', true)
  
  // Merge database rule hashes if they exist
  const ruleMap: Record<string, string> = {}
  if (dbRules) {
    for (const rule of dbRules) {
      ruleMap[(rule as any).rule_key] = (rule as any).hash || ''
    }
  }
  
  // Create deterministic JSON representation
  const canonical = {
    finality_rules: {
      ...rules.finality_rules,
      db_hash: ruleMap.finality_rules || '',
    },
    reliance_rules: {
      ...rules.reliance_rules,
      db_hash: ruleMap.reliance_rules || '',
    },
    assumption_rules: {
      ...rules.assumption_rules,
      db_hash: ruleMap.assumption_rules || '',
    },
    canonical_origin_rules: {
      ...rules.canonical_origin_rules,
      db_hash: ruleMap.canonical_origin_rules || '',
    },
    ledger_rules: {
      ...rules.ledger_rules,
      db_hash: ruleMap.ledger_rules || '',
    },
    derived_state_rules: {
      ...rules.derived_state_rules,
      db_hash: ruleMap.derived_state_rules || '',
    },
    skip_execution_rules: {
      ...rules.skip_execution_rules,
      db_hash: ruleMap.skip_execution_rules || '',
    },
    authority_stage_rules: {
      ...rules.authority_stage_rules,
      db_hash: ruleMap.authority_stage_rules || '',
    },
  }
  
  // Sort keys for deterministic serialization
  const sorted = JSON.stringify(canonical, Object.keys(canonical).sort())
  
  // Compute SHA256 hash
  return createHash('sha256').update(sorted, 'utf8').digest('hex')
}

/**
 * Get current active protocol version hash.
 */
export async function getActiveProtocolHash(): Promise<string | null> {
  const supabase = await createClient()
  
  const { data: state } = await supabase
    .from('system_protocol_state')
    .select('current_version_id')
    .eq('id', 'singleton')
    .single()
  
  if (!state || !(state as any).current_version_id) {
    return null
  }
  
  const { data: version } = await supabase
    .from('protocol_versions')
    .select('constitutional_hash')
    .eq('id', (state as any).current_version_id)
    .eq('status', 'active')
    .single()
  
  return (version as any)?.constitutional_hash ?? null
}
