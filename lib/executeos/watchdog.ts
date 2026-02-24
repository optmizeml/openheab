/**
 * Execution Watchdog
 * Monitors runs that have no events for N minutes
 * Emits heartbeat or marks as "paused_needs_attention"
 */

import { createClient } from '@/lib/supabase/server'
import { emitEvent } from './engine'
import { logger } from '@/lib/logger'

const STUCK_THRESHOLD_MINUTES = 5 // Consider stuck if no events for 5 minutes
const HEARTBEAT_INTERVAL_MINUTES = 2 // Emit heartbeat every 2 minutes if running

interface StuckRun {
  runId: string
  goalId: string
  userId: string
  lastEventTs: string | null
  status: string
  minutesSinceLastEvent: number
}

/**
 * Check for stuck runs and emit heartbeats or mark as needs attention
 */
export async function checkStuckRuns(): Promise<void> {
  const supabase = await createClient()
  const now = new Date()
  const thresholdMs = STUCK_THRESHOLD_MINUTES * 60 * 1000

  try {
    // Get all running/pending runs
    const { data: runs, error: runsError } = await supabase
      .from('execution_runs')
      .select('id, goal_id, status, started_at')
      .in('status', ['running', 'pending'])

    if (runsError) {
      logger.error('Failed to fetch runs for watchdog', runsError)
      return
    }

    if (!runs || runs.length === 0) {
      return
    }

    const stuckRuns: StuckRun[] = []

    for (const run of runs) {
      // Get last event for this run
      const { data: lastEvent } = await supabase
        .from('execution_events')
        .select('ts')
        .eq('run_id', run.id)
        .order('ts', { ascending: false })
        .limit(1)
        .single()

      const lastEventTs = lastEvent?.ts || run.started_at
      const lastEventTime = lastEventTs ? new Date(lastEventTs) : new Date(run.started_at)
      const minutesSinceLastEvent = (now.getTime() - lastEventTime.getTime()) / (60 * 1000)

      // If no events for threshold, mark as stuck
      if (minutesSinceLastEvent >= STUCK_THRESHOLD_MINUTES) {
        // Get goal info
        const { data: goal } = await supabase
          .from('goals')
          .select('user_id')
          .eq('id', run.goal_id)
          .single()

        if (goal) {
          stuckRuns.push({
            runId: run.id,
            goalId: run.goal_id,
            userId: goal.user_id,
            lastEventTs,
            status: run.status,
            minutesSinceLastEvent: Math.floor(minutesSinceLastEvent),
          })
        }
      } else if (minutesSinceLastEvent >= HEARTBEAT_INTERVAL_MINUTES) {
        // Emit heartbeat if running but no recent events
        await emitEvent(run.id, run.goal_id, {
          kind: 'info',
          message: 'Monitoring and ready to execute',
          data: {
            heartbeat: true,
            lastEvent: lastEventTs,
            minutesSinceLastEvent: Math.floor(minutesSinceLastEvent),
          },
        })
      }
    }

    // Handle stuck runs
    for (const stuck of stuckRuns) {
      logger.warn('Stuck run detected', {
        runId: stuck.runId,
        goalId: stuck.goalId,
        minutesSinceLastEvent: stuck.minutesSinceLastEvent,
      })

      // Emit event marking as needs attention
      await emitEvent(stuck.runId, stuck.goalId, {
        kind: 'warning',
        message: `Execution appears paused. No events for ${stuck.minutesSinceLastEvent} minutes.`,
        data: {
          reason: 'no_events_threshold',
          minutesSinceLastEvent: stuck.minutesSinceLastEvent,
          lastEvent: stuck.lastEventTs,
          action: 'check_integrations_or_resume',
        },
      })

      // Optionally pause the run
      await supabase
        .from('execution_runs')
        .update({
          status: 'paused',
          metadata: {
            paused_reason: 'watchdog_stuck_detection',
            paused_at: now.toISOString(),
            minutesSinceLastEvent: stuck.minutesSinceLastEvent,
          },
        })
        .eq('id', stuck.runId)

      // Update goal status
      await supabase
        .from('goals')
        .update({
          status: 'paused',
          paused_at: now.toISOString(),
        })
        .eq('id', stuck.goalId)
    }

    if (stuckRuns.length > 0) {
      logger.info('Watchdog processed stuck runs', {
        count: stuckRuns.length,
        runIds: stuckRuns.map(r => r.runId),
      })
    }
  } catch (error: any) {
    logger.error('Watchdog error', error)
  }
}
