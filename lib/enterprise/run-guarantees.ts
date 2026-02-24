/**
 * PHASE 1: Run Guarantees
 * 
 * Every completed run records guarantees explaining reliability
 */

import { createClient } from '@/lib/supabase/server'

export type GuaranteeType = 'verified' | 'timed' | 'retried' | 'manual_required'

export interface RunGuarantee {
  id: string
  runId: string
  guaranteeType: GuaranteeType
  satisfied: boolean
  details?: Record<string, unknown>
  createdAt: string
}

/**
 * Record a guarantee for a run
 */
export async function recordRunGuarantee(
  runId: string,
  guaranteeType: GuaranteeType,
  satisfied: boolean,
  details?: Record<string, unknown>
): Promise<void> {
  const supabase = await createClient()
  
  await supabase
    .from('run_guarantees')
    .insert({
      run_id: runId,
      guarantee_type: guaranteeType,
      satisfied,
      details: details || {},
    })
}

/**
 * Record guarantees for a completed run
 */
export async function recordCompletedRunGuarantees(
  runId: string,
  terminal: string,
  proofAnchorCount: number,
  sideEffectCount: number,
  retryCount: number,
  executionTimeMs: number
): Promise<void> {
  // Verified guarantee: run completed with proof
  if (terminal === 'COMPLETE_WITH_PROOF' && proofAnchorCount > 0) {
    await recordRunGuarantee(
      runId,
      'verified',
      true,
      {
        proofAnchorCount,
        sideEffectCount,
      }
    )
  }
  
  // Timed guarantee: run completed within expected time
  const expectedTimeMs = sideEffectCount * 30000 // 30s per side effect
  if (executionTimeMs <= expectedTimeMs * 1.5) {
    await recordRunGuarantee(
      runId,
      'timed',
      true,
      {
        executionTimeMs,
        expectedTimeMs,
        sideEffectCount,
      }
    )
  } else {
    await recordRunGuarantee(
      runId,
      'timed',
      false,
      {
        executionTimeMs,
        expectedTimeMs,
        sideEffectCount,
        exceededBy: executionTimeMs - expectedTimeMs,
      }
    )
  }
  
  // Retried guarantee: run was retried
  if (retryCount > 0) {
    await recordRunGuarantee(
      runId,
      'retried',
      retryCount <= 3, // Satisfied if <= 3 retries
      {
        retryCount,
      }
    )
  }
  
  // Manual required guarantee: run needed manual intervention
  if (terminal === 'NEEDS_YOU' || terminal === 'NEEDS_VERIFICATION') {
    await recordRunGuarantee(
      runId,
      'manual_required',
      true,
      {
        terminal,
        reason: terminal === 'NEEDS_YOU' ? 'user_action_required' : 'verification_required',
      }
    )
  }
}

/**
 * Get guarantees for a run
 */
export async function getRunGuarantees(runId: string): Promise<RunGuarantee[]> {
  const supabase = await createClient()
  
  const { data: guarantees } = await supabase
    .from('run_guarantees')
    .select('*')
    .eq('run_id', runId)
    .order('created_at', { ascending: true })
  
  return (guarantees || []).map(g => ({
    id: g.id,
    runId: g.run_id,
    guaranteeType: g.guarantee_type as GuaranteeType,
    satisfied: g.satisfied,
    details: g.details || undefined,
    createdAt: g.created_at,
  }))
}
