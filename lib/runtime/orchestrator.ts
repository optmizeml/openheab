/**
 * Global orchestrator: heartbeat for always-on runtime.
 * Pulls active orgs; evaluates guardian, circuit, routines, drift, pack health;
 * triggers execution/suggestions/compression via job queue or returns summary.
 * Cron routes call runGlobalOrchestratorTick() for a single coordinated tick.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { getSystemProtocolMode } from '@/lib/guardian/mode'
import { isCircuitOpen } from '@/lib/v12_3/system-circuit-breaker'
import { enqueueRoutine, enqueueMaintenance, getJobQueue } from './job-queue'

export interface OrchestratorTickResult {
  ok: boolean
  evaluatedOrgs: number
  skippedGuardian: boolean
  skippedCircuit: number
  enqueuedRoutines: number
  enqueuedMaintenance: number
  error?: string
}

const MAX_ORGS_PER_TICK = 50

/**
 * Run one global orchestrator tick. Call from cron (e.g. operator-loop or a dedicated cron).
 * Does not execute plans directly; enqueues routine/maintenance jobs for workers or returns counts.
 */
export async function runGlobalOrchestratorTick(
  supabase: SupabaseClient
): Promise<OrchestratorTickResult> {
  const result: OrchestratorTickResult = {
    ok: true,
    evaluatedOrgs: 0,
    skippedGuardian: false,
    skippedCircuit: 0,
    enqueuedRoutines: 0,
    enqueuedMaintenance: 0,
  }

  try {
    const { mode } = await getSystemProtocolMode()
    if (mode === 'halted' || mode === 'unsafe') {
      result.skippedGuardian = true
      return result
    }

    const { data: orgs } = await supabase
      .from('organizations')
      .select('id')
      .limit(MAX_ORGS_PER_TICK)

    if (!orgs?.length) {
      return result
    }

    result.evaluatedOrgs = orgs.length
    const queue = getJobQueue()

    for (const row of orgs as { id: string }[]) {
      const orgId = row.id
      if (isCircuitOpen(`orchestrator:${orgId}`)) {
        result.skippedCircuit += 1
        continue
      }

      const { data: routines } = await supabase
        .from('operator_routines')
        .select('id, next_run_at')
        .eq('organization_id', orgId)
        .eq('active', true)
        .lte('next_run_at', new Date().toISOString())
        .limit(5)

      if (routines?.length) {
        for (const r of routines as { id: string; next_run_at: string }[]) {
          const id = await queue.enqueueRoutine({
            organizationId: orgId,
            routineId: r.id,
            runAt: r.next_run_at,
          })
          if (id) result.enqueuedRoutines += 1
        }
      }

      const id = await queue.enqueueMaintenance({
        organizationId: orgId,
        maintenanceType: 'drift',
      })
      if (id) result.enqueuedMaintenance += 1
    }

    return result
  } catch (e) {
    result.ok = false
    result.error = (e as Error).message
    return result
  }
}
