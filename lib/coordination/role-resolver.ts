/**
 * AOR — Role resolver. Resolve local role and recommended behavior (deterministic).
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import type { ActionFamily } from './action-family'

export type ResolvedRole = 'executor' | 'confirmer' | 'observer'
export type RecommendedBehavior = 'attempt_execution' | 'wait_for_other' | 'observe_only'

export interface ResolveLocalRoleResult {
  localRole: ResolvedRole
  dominantRoleExists: boolean
  recommendedBehavior: RecommendedBehavior
}

/**
 * Resolve local role and recommended behavior for (subjectHash, actionFamily, localOrgHash).
 * Never prevents execution — only recommends.
 */
export async function resolveLocalRole(
  supabase: SupabaseClient,
  params: {
    subjectHash: string
    actionFamily: ActionFamily
    localOrgHash: string
    coordinationLevel?: 'isolated' | 'observed' | 'aligned' | 'synchronized'
  }
): Promise<ResolveLocalRoleResult> {
  const { data: rows } = await supabase
    .from('subject_role_memory')
    .select('org_id_hash, role, executions, conflicts')
    .eq('subject_hash', params.subjectHash)
    .eq('action_family', params.actionFamily)
    .order('last_seen_at', { ascending: false })

  const all = (rows ?? []) as Array<{ org_id_hash: string; role: string | null; executions: number; conflicts: number }>
  const local = all.find((r) => r.org_id_hash === params.localOrgHash)
  const others = all.filter((r) => r.org_id_hash !== params.localOrgHash)

  const localRole: ResolvedRole = (local?.role as ResolvedRole) ?? 'observer'
  const executors = all.filter((r) => r.role === 'executor')
  const dominantRoleExists = executors.length >= 1
  const otherExecutor = others.some((r) => r.role === 'executor')

  if (params.coordinationLevel === 'synchronized' && executors.length >= 1) {
    const exec = executors[0]
    const conflictRate = (exec.executions ?? 0) > 0 ? (exec.conflicts ?? 0) / exec.executions : 0
    const executorStable = (exec.executions ?? 0) >= 8 && conflictRate < 0.15
    if (executorStable && (localRole === 'confirmer' || localRole === 'observer')) {
      return {
        localRole,
        dominantRoleExists: true,
        recommendedBehavior: 'observe_only',
      }
    }
  }

  if (otherExecutor && localRole === 'confirmer') {
    return {
      localRole,
      dominantRoleExists: true,
      recommendedBehavior: 'wait_for_other',
    }
  }

  if (!dominantRoleExists) {
    return {
      localRole,
      dominantRoleExists: false,
      recommendedBehavior: 'attempt_execution',
    }
  }

  if (localRole === 'executor') {
    return {
      localRole: 'executor',
      dominantRoleExists: true,
      recommendedBehavior: 'attempt_execution',
    }
  }

  if (localRole === 'observer') {
    return {
      localRole: 'observer',
      dominantRoleExists: true,
      recommendedBehavior: 'observe_only',
    }
  }

  return {
    localRole,
    dominantRoleExists: true,
    recommendedBehavior: 'attempt_execution',
  }
}

/**
 * Compute executor stability for verify headers: high | medium | low.
 */
export function executorStability(executions: number, conflicts: number): 'low' | 'medium' | 'high' {
  const rate = executions > 0 ? conflicts / executions : 0
  if (executions >= 20 && rate < 0.05) return 'high'
  if (executions >= 8 && rate < 0.15) return 'medium'
  return 'low'
}
