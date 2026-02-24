/**
 * Atomic strategy escalation: at most one successful switch per window.
 * Uses in-memory 3s lock + DB compare-and-set to avoid duplicate STRATEGY_SWITCH.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import {
  getNextStrategy,
  getStrategyElapsedMs,
  applyStrategySwitch,
  isStrategySwitchLocked,
  setStrategySwitchLock,
  type ExecutionStrategy,
} from './liveness'

export interface TryEscalateResult {
  switched: boolean
  from?: ExecutionStrategy
  to?: ExecutionStrategy
  elapsed_ms?: number
}

/**
 * Try to escalate strategy. Idempotent: no-op if already needs_you, run terminal,
 * switch locked (3s TTL), or DB CAS fails (another switch already happened).
 */
export async function tryEscalateStrategy(
  supabase: SupabaseClient,
  goalId: string,
  runId: string,
  reason: string
): Promise<TryEscalateResult> {
  if (isStrategySwitchLocked(runId)) return { switched: false }

  const { data: runRow, error: readErr } = await supabase
    .from('execution_runs')
    .select('metadata, status')
    .eq('id', runId)
    .eq('goal_id', goalId)
    .single()

  if (readErr || !runRow) return { switched: false }
  const meta = (runRow as { metadata?: Record<string, unknown> }).metadata || {}
  const terminal = meta.terminal as string | undefined
  const current = (meta.currentStrategy as ExecutionStrategy) || 'native'
  const tried = (meta.strategiesTried as ExecutionStrategy[]) || []

  if (terminal != null && terminal !== '') return { switched: false }
  if (current === 'needs_you') return { switched: false }

  const to = getNextStrategy(current)
  if (tried.includes(to)) return { switched: false }

  const elapsed = getStrategyElapsedMs(runId) ?? 0
  const now = new Date().toISOString()
  const newMeta = {
    ...meta,
    currentStrategy: to,
    strategySwitchAt: now,
    strategiesTried: [...new Set([...tried, to])],
  }

  const { data: updated, error: updateErr } = await supabase
    .from('execution_runs')
    .update({ metadata: newMeta })
    .eq('id', runId)
    .eq('goal_id', goalId)
    .eq('metadata->>currentStrategy', current)
    .is('metadata->terminal', null)
    .select('id')
    .maybeSingle()

  if (updateErr || updated == null) return { switched: false }

  if (updateErr || !updated) return { switched: false }

  setStrategySwitchLock(runId)
  applyStrategySwitch(runId, to)
  return { switched: true, from: current, to, elapsed_ms: elapsed }
}
