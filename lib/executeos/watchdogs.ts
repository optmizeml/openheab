/**
 * Self-Healing Watchdogs
 * 
 * Detects stuck runs and auto-recovers where safe
 */

import { createClient } from '@/lib/supabase/server'
import { connectorRegistry } from '@/lib/connectors'

export interface StuckRun {
  runId: string
  userId: string
  lastEventAt: string
  stuckForMinutes: number
  steps: Array<{
    id: string
    status: string
    capability?: string
    isIdempotent: boolean
  }>
}

export interface RecoveryAction {
  type: 'retry' | 'pause' | 'escalate'
  stepId: string
  reason: string
  safe: boolean
}

/**
 * Detect stuck runs (no events for N minutes)
 */
export async function detectStuckRuns(thresholdMinutes: number = 5): Promise<StuckRun[]> {
  const supabase = await createClient()
  const threshold = new Date(Date.now() - thresholdMinutes * 60 * 1000).toISOString()

  // Find runs with no recent events
  const { data: runs } = await supabase
    .from('execution_runs')
    .select('id, user_id, created_at, status')
    .eq('status', 'running')
    .lt('updated_at', threshold)

  if (!runs || runs.length === 0) {
    return []
  }

  const stuckRuns: StuckRun[] = []

  for (const run of runs) {
    // Get last event (try both event tables)
    let lastEvent: any = null
    
    // Try execution_events first
    const { data: execEvent } = await supabase
      .from('execution_events')
      .select('ts')
      .eq('run_id', run.id)
      .order('ts', { ascending: false })
      .limit(1)
      .single()
    
    if (execEvent) {
      lastEvent = { created_at: execEvent.ts }
    } else {
      // Fallback to events table
      const { data: event } = await supabase
        .from('events')
        .select('created_at')
        .eq('run_id', run.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .single()
      
      lastEvent = event
    }

    if (!lastEvent) {
      // No events at all, definitely stuck
      const stuckFor = Math.floor((Date.now() - new Date(run.created_at).getTime()) / (60 * 1000))
      stuckRuns.push({
        runId: run.id,
        userId: run.user_id,
        lastEventAt: run.created_at,
        stuckForMinutes: stuckFor,
        steps: [],
      })
      continue
    }

    const lastEventTime = new Date(lastEvent.created_at).getTime()
    const stuckFor = Math.floor((Date.now() - lastEventTime) / (60 * 1000))

    if (stuckFor >= thresholdMinutes) {
      // Get steps for this run
      const { data: steps } = await supabase
        .from('execution_steps')
        .select('id, status, capability, is_idempotent')
        .eq('run_id', run.id)
        .in('status', ['pending', 'running'])
        .limit(50) // Limit to prevent large queries

      stuckRuns.push({
        runId: run.id,
        userId: run.user_id,
        lastEventAt: lastEvent.created_at,
        stuckForMinutes: stuckFor,
        steps: (steps || []).map(s => ({
          id: s.id,
          status: s.status,
          capability: s.capability,
          isIdempotent: s.is_idempotent ?? false,
        })),
      })
    }
  }

  return stuckRuns
}

/**
 * Generate recovery actions for stuck run
 */
export async function generateRecoveryActions(stuckRun: StuckRun): Promise<RecoveryAction[]> {
  const actions: RecoveryAction[] = []

  for (const step of stuckRun.steps) {
    // Check if step is idempotent (safe to retry)
    if (step.isIdempotent && step.status === 'pending') {
      actions.push({
        type: 'retry',
        stepId: step.id,
        reason: 'Idempotent step stuck, safe to retry',
        safe: true,
      })
    } else if (step.status === 'running' && step.capability) {
      // Check if capability is risky
      const isRisky = isRiskyCapability(step.capability)
      
      if (isRisky) {
        actions.push({
          type: 'pause',
          stepId: step.id,
          reason: 'Risky step stuck, requires clarification',
          safe: false,
        })
      } else {
        actions.push({
          type: 'retry',
          stepId: step.id,
          reason: 'Non-risky step stuck, safe to retry',
          safe: true,
        })
      }
    } else {
      // Unknown state, escalate
      actions.push({
        type: 'escalate',
        stepId: step.id,
        reason: 'Step in unknown state, requires user intervention',
        safe: false,
      })
    }
  }

  return actions
}

/**
 * Check if capability is risky (should not auto-retry)
 */
function isRiskyCapability(capability: string): boolean {
  const riskyPatterns = [
    'email.send',
    'browser.submit',
    'webhook.send',
    'calendar.create',
    'messaging.send',
  ]

  return riskyPatterns.some(pattern => capability.includes(pattern))
}

/**
 * Execute recovery actions
 */
export async function executeRecovery(
  stuckRun: StuckRun,
  actions: RecoveryAction[]
): Promise<{
  retried: number
  paused: number
  escalated: number
  report: string
}> {
  const supabase = await createClient()
  let retried = 0
  let paused = 0
  let escalated = 0
  const reportLines: string[] = []

  for (const action of actions) {
    switch (action.type) {
      case 'retry':
        // Retry safe step
        await supabase
          .from('execution_steps')
        .update({
          status: 'pending',
          error: null,
        })
        .eq('id', action.stepId)
          .eq('id', action.stepId)

        retried++
        reportLines.push(`✅ Retried step ${action.stepId}: ${action.reason}`)
        break

      case 'pause':
        // Pause risky step
        await supabase
          .from('execution_steps')
          .update({
            status: 'paused',
            error: action.reason,
          })
          .eq('id', action.stepId)

        // Emit event for user (try execution_events first)
        try {
          await supabase.from('execution_events').insert({
            run_id: stuckRun.runId,
            kind: 'execution_paused',
            data: {
              stepId: action.stepId,
              reason: action.reason,
              message: 'Step paused due to timeout. Please review and approve to continue.',
            },
            ts: new Date().toISOString(),
          })
        } catch {
          // Fallback to events table
          await supabase.from('events').insert({
            run_id: stuckRun.runId,
            kind: 'execution_paused',
            data: {
              stepId: action.stepId,
              reason: action.reason,
              message: 'Step paused due to timeout. Please review and approve to continue.',
            },
            created_at: new Date().toISOString(),
          })
        }

        paused++
        reportLines.push(`⏸️  Paused step ${action.stepId}: ${action.reason}`)
        break

      case 'escalate':
        // Escalate to user
        try {
          await supabase.from('execution_events').insert({
            run_id: stuckRun.runId,
            kind: 'recovery_escalation',
            data: {
              stepId: action.stepId,
              reason: action.reason,
              message: 'Run appears stuck. Please review and take action.',
            },
            ts: new Date().toISOString(),
          })
        } catch {
          await supabase.from('events').insert({
            run_id: stuckRun.runId,
            kind: 'recovery_escalation',
            data: {
              stepId: action.stepId,
              reason: action.reason,
              message: 'Run appears stuck. Please review and take action.',
            },
            created_at: new Date().toISOString(),
          })
        }

        escalated++
        reportLines.push(`🚨 Escalated step ${action.stepId}: ${action.reason}`)
        break
    }
  }

  // Generate recovery report
  const report = `Run Recovery Report

Run ID: ${stuckRun.runId}
Stuck for: ${stuckRun.stuckForMinutes} minutes

Actions Taken:
${reportLines.join('\n')}

${retried > 0 ? `✅ Retried ${retried} safe step(s)` : ''}
${paused > 0 ? `⏸️  Paused ${paused} risky step(s)` : ''}
${escalated > 0 ? `🚨 Escalated ${escalated} step(s) to user` : ''}

${escalated > 0 ? '\n⚠️  User intervention required for escalated steps.' : ''}
`

  // Store report
  await supabase.from('recovery_reports').insert({
    id: `recovery_${Date.now()}`,
    run_id: stuckRun.runId,
    user_id: stuckRun.userId,
    report: report,
    created_at: new Date().toISOString(),
  })

  // Emit event with report
  try {
    await supabase.from('execution_events').insert({
      run_id: stuckRun.runId,
      kind: 'recovery_completed',
      data: {
        report: report,
        retried,
        paused,
        escalated,
      },
      ts: new Date().toISOString(),
    })
  } catch {
    await supabase.from('events').insert({
      run_id: stuckRun.runId,
      kind: 'recovery_completed',
      data: {
        report: report,
        retried,
        paused,
        escalated,
      },
      created_at: new Date().toISOString(),
    })
  }

  return {
    retried,
    paused,
    escalated,
    report,
  }
}

/**
 * Run watchdog (called by cron)
 */
export async function runWatchdog(): Promise<{
  detected: number
  recovered: number
  escalated: number
}> {
  const stuckRuns = await detectStuckRuns(5) // 5 minute threshold

  let recovered = 0
  let escalated = 0

  for (const stuckRun of stuckRuns) {
    const actions = await generateRecoveryActions(stuckRun)
    const result = await executeRecovery(stuckRun, actions)

    if (result.escalated > 0) {
      escalated++
    } else {
      recovered++
    }
  }

  return {
    detected: stuckRuns.length,
    recovered,
    escalated,
  }
}
