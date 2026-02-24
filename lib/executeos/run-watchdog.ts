/**
 * Run watchdog: crash recovery and visibility.
 * Runs every 60s (via cron). On each run:
 * - Find execution_runs where status=running and terminal is null
 * - If lastEventAt > 2×HEARTBEAT: re-register liveness, emit STILL_WORKING once
 * - If run age > hard limit: setNeedsYouTerminal
 * Never restarts pipeline; only recovers visibility and enforces terminal.
 */

import { createClient } from '@/lib/supabase/server'
import { registerRunLiveness } from './liveness'
import { RUN_HARD_LIMIT_MS } from './liveness'
import { setNeedsYouTerminal } from './engine'
import { emitEvent } from './engine'
import { tryAcquireOrRenewLease } from './run-leader'
import { logRunObservability } from './observability-run'

const HEARTBEAT_MS = 30000
const STALE_THRESHOLD_MS = 2 * HEARTBEAT_MS
const NEEDS_YOU_MSG = "I couldn't safely finish this automatically. Confirm or complete this step."

export interface RunWatchdogResult {
  scanned: number
  recovered: number
  terminalized: number
}

export async function runRunWatchdog(): Promise<RunWatchdogResult> {
  const supabase = await createClient()
  const result: RunWatchdogResult = { scanned: 0, recovered: 0, terminalized: 0 }

  const { data: rows } = await supabase
    .from('execution_runs')
    .select('id, goal_id, status, metadata, started_at, created_at')
    .eq('status', 'running')

  const runs = (rows || []).filter((r: { metadata?: { terminal?: string } }) => !(r.metadata && r.metadata.terminal))
  if (runs.length === 0) return result
  result.scanned = runs.length

  for (const run of runs) {
    const runId = (run as { id: string }).id
    const goalId = (run as { goal_id: string }).goal_id
    const meta = (run as { metadata?: Record<string, unknown> }).metadata || {}
    const lastEventAt = meta.lastEventAt as string | undefined
    const startedAt = (run as { started_at?: string }).started_at ?? (run as { created_at?: string }).created_at ?? new Date().toISOString()
    const runAgeMs = Date.now() - new Date(startedAt).getTime()

    if (runAgeMs >= RUN_HARD_LIMIT_MS) {
      const acquired = await tryAcquireOrRenewLease(runId, supabase, { goalId })
      if (!acquired) continue
      logRunObservability('WATCHDOG_TAKEOVER', { goalId, runId, timestamp: new Date().toISOString(), reason: 'hard_limit' })
      const { data: goal } = await supabase.from('goals').select('user_id').eq('id', goalId).single()
      const userId = (goal as { user_id?: string } | null)?.user_id
      if (userId) {
        await setNeedsYouTerminal(goalId, runId, NEEDS_YOU_MSG, 'exceeded safe runtime (watchdog)', userId, supabase)
        result.terminalized++
      }
      continue
    }

    // When lastEventAt is missing or invalid (non-ISO / bad parse), treat as stale so we recover and emit STILL_WORKING; emitEvent persists lastEventAt.
    let lastMs = STALE_THRESHOLD_MS + 1
    if (lastEventAt != null && lastEventAt !== '') {
      const lastEventDate = new Date(lastEventAt)
      if (!isNaN(lastEventDate.getTime())) lastMs = Date.now() - lastEventDate.getTime()
    }
    if (lastMs < STALE_THRESHOLD_MS) continue

    const { data: goal } = await supabase.from('goals').select('user_id').eq('id', goalId).single()
    const userId = (goal as { user_id?: string } | null)?.user_id
    if (!userId) continue

    // Don't emit if run is no longer running or terminal was set (preserve terminal invariants).
    const { data: runNow } = await supabase.from('execution_runs').select('status, metadata').eq('id', runId).single()
    const metaNow = (runNow as { metadata?: { terminal?: string }; status?: string } | null)?.metadata
    const statusNow = (runNow as { status?: string } | null)?.status
    if (statusNow !== 'running' || (metaNow && metaNow.terminal)) continue

    const acquired = await tryAcquireOrRenewLease(runId, supabase, { goalId })
    if (!acquired) continue
    logRunObservability('WATCHDOG_TAKEOVER', { goalId, runId, timestamp: new Date().toISOString(), reason: 'stale_recovery' })

    registerRunLiveness(runId, goalId)
    try {
      await emitEvent(runId, goalId, {
        kind: 'info',
        message: 'Still working…',
        data: { status: 'STILL_WORKING', timestamp: new Date().toISOString(), source: 'watchdog' },
      }, userId)
      result.recovered++
    } catch {
      // Run may already be terminal or invariant
    }
  }

  return result
}
