export const dynamic = 'force-dynamic'
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { OrchestratorRunner } from '@/lib/orchestrator/runner'
import { createLogger } from '@/lib/observability/logger'
import { trackMetric } from '@/lib/observability/metrics'
import { canRunOrchestrator, incrementOrchestratorRunFallback } from '@/lib/utils/subscriptions'
import { getPlanLimits } from '@/lib/utils/entitlements'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function POST(request: Request) {
  const logger = createLogger(request)

  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      await logger.warn('Orchestrator run: unauthorized')
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Get identity profile
    const { data: profile } = await supabase
      .from('identity_profiles')
      .select('*')
      .eq('user_id', user.id)
      .single()

    if (!profile) {
      await logger.warn('Orchestrator run: no identity profile', { userId: user.id })
      return NextResponse.json({ error: 'Identity profile not found' }, { status: 400 })
    }

    // Check if autopilot is enabled
    if (profile.autopilot_enabled === false) {
      return NextResponse.json({ 
        executed: 0, 
        queued: 0, 
        blocked: 0, 
        errors: ['Autopilot is disabled'] 
      })
    }

    // Check quiet hours
    if (profile.quiet_hours?.enabled) {
      const now = new Date()
      const currentHour = now.getHours()
      const currentMinute = now.getMinutes()
      const currentTime = `${String(currentHour).padStart(2, '0')}:${String(currentMinute).padStart(2, '0')}`

      const quietStart = profile.quiet_hours.start || '22:00'
      const quietEnd = profile.quiet_hours.end || '08:00'

      // Simple check (assumes quiet hours don't cross midnight)
      if (currentTime >= quietStart || currentTime <= quietEnd) {
        return NextResponse.json({ 
          executed: 0, 
          queued: 0, 
          blocked: 0, 
          errors: ['Quiet hours active'] 
        })
      }
    }

    // Check plan limits (can user run orchestrator today?)
    const runCheck = await canRunOrchestrator(user.id)
    if (!runCheck.canRun) {
      return NextResponse.json({
        executed: 0,
        queued: 0,
        blocked: 0,
        errors: [runCheck.reason || 'Daily limit reached'],
        requiresUpgrade: true,
        limitInfo: {
          runsToday: runCheck.runsToday,
          maxRuns: runCheck.maxRuns,
        },
      })
    }

    // Get plan budget limits
    const planLimits = await getPlanLimits(user.id)

    // Run orchestrator with plan limits
    const runner = new OrchestratorRunner(user.id, profile, logger.getCorrelationId())
    const result = await runner.run({
      maxActionsPerRun: planLimits.maxActionsPerRun,
      maxSendsPerRun: planLimits.maxExternalSendsPerRun,
    })

    // Increment run count if successful
    if (result.executed > 0 || result.queued > 0) {
      await incrementOrchestratorRunFallback(user.id)
    }

    // Check if limits were hit
    if (result.exceededBudget) {
      result.errors.push('Plan limit reached. Upgrade for more capacity.')
      result.requiresUpgrade = true
    }

    await trackMetric('orchestrator_run', 'success', {
      userId: user.id,
      metadata: result,
    })

    return NextResponse.json(result)
  } catch (error: any) {
    await logger.error('Orchestrator run error', { error: error.message })
    await trackMetric('orchestrator_run', 'failure', { errorMessage: error.message })
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
