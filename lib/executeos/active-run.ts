/**
 * Single active run per goal: prevent duplicate runs.
 * Active = run exists and is not terminal (status running/paused and no metadata.terminal).
 */

import type { SupabaseClient } from '@supabase/supabase-js'

const TERMINAL_VALUES = ['COMPLETE_WITH_PROOF', 'NEEDS_VERIFICATION', 'NEEDS_YOU', 'FAILED']

export class RunAlreadyActiveError extends Error {
  readonly code = 'RUN_ALREADY_ACTIVE'
  constructor(
    public readonly goalId: string,
    public readonly runId: string
  ) {
    super(`RUN_ALREADY_ACTIVE: goal ${goalId} already has active run ${runId}`)
    this.name = 'RunAlreadyActiveError'
  }
}

/**
 * Returns the active run id for a goal if one exists.
 * Active = status in ('running','paused') and (metadata->>'terminal' is null or not in terminal set).
 */
export async function getActiveRunForGoal(
  supabase: SupabaseClient,
  goalId: string
): Promise<{ runId: string } | null> {
  const { data: run, error } = await supabase
    .from('execution_runs')
    .select('id, status, metadata')
    .eq('goal_id', goalId)
    .in('status', ['running', 'paused'])
    .order('started_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (error || !run) return null
  const meta = (run as { metadata?: { terminal?: string } }).metadata
  const terminal = meta?.terminal
  if (terminal && TERMINAL_VALUES.includes(terminal)) return null
  return { runId: (run as { id: string }).id }
}
