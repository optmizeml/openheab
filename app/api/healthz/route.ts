/**
 * Health Check Endpoint
 * 
 * Fast, non-blocking health checks with hard timeouts
 * Must respond within 1s normally, 2s worst-case
 */

import { NextResponse } from 'next/server'
import { runFastHealthChecks } from '@/lib/validation/fast-health-check'
import { validateStartup } from '@/lib/validation/startup-validation'
import { createServiceClient } from '@/lib/supabase/service'
import { getSystemProtocolMode } from '@/lib/guardian/mode'
import { isSafeModeEnabled } from '@/lib/execution/safe-mode'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

// Validate on module load (runs once per server instance)
if (typeof window === 'undefined') {
  // Server-side only
  validateStartup().catch((error) => {
    console.error('[Health Check] Startup validation failed:', error)
    // Don't throw - allow health check to still work
  })
}

const TOTAL_TIMEOUT = 2000 // 2 seconds total

export async function GET(request: Request) {
  const startTime = Date.now()
  
  // Global timeout - ensure we never hang
  const globalController = new AbortController()
  const globalTimeoutId = setTimeout(() => {
    globalController.abort()
  }, TOTAL_TIMEOUT)

  try {
    // Run fast health checks with individual timeouts
    const healthResult = await Promise.race([
      runFastHealthChecks(),
      new Promise<never>((_, reject) => {
        globalController.signal.addEventListener('abort', () => {
          reject(new Error('Health check global timeout after 2s'))
        })
      }),
    ])

    clearTimeout(globalTimeoutId)
    const totalDuration = Date.now() - startTime

    // Determine HTTP status
    let httpStatus = 200
    if (healthResult.status === 'fail') {
      httpStatus = 503
    } else if (healthResult.status === 'degraded') {
      httpStatus = 200 // Still return 200, but mark as degraded
    }

    // Production health contract metrics
    const supabase = createServiceClient()
    const { data: openBreakers } = await supabase
      .from('provider_circuit_breakers')
      .select('id')
      .in('state', ['open', 'locked_open'])
      .limit(1000)

    const { data: sloBreaches } = await supabase
      .from('execution_error_budgets')
      .select('organization_id')
      .lte('error_budget_remaining', 0)
      .limit(1000)

    const { data: autopilotPaused } = await supabase
      .from('org_execution_overrides')
      .select('organization_id')
      .eq('execution_disabled', true)
      .limit(1000)

    const { mode: guardianMode } = await getSystemProtocolMode()
    const safeMode = isSafeModeEnabled()

    // Determine overall status
    let overallStatus: 'healthy' | 'degraded' | 'incident' = 'healthy'
    if (healthResult.status === 'fail' || guardianMode === 'halted' || guardianMode === 'unsafe') {
      overallStatus = 'incident'
    } else if (
      healthResult.status === 'degraded' ||
      (openBreakers?.length || 0) > 10 ||
      (sloBreaches?.length || 0) > 0 ||
      safeMode
    ) {
      overallStatus = 'degraded'
    }

    return NextResponse.json(
      {
        status: overallStatus,
        timestamp: new Date().toISOString(),
        duration: totalDuration,
        checks: healthResult.checks.map(c => ({
          name: c.name,
          status: c.status,
          duration: c.duration,
          ...(c.error && { error: c.error }),
          ...(c.details && { details: c.details }),
        })),
        summary: {
          totalChecks: healthResult.checks.length,
          passed: healthResult.checks.filter(c => c.status === 'ok').length,
          degraded: healthResult.checks.filter(c => c.status === 'degraded').length,
          failed: healthResult.checks.filter(c => c.status === 'fail').length,
        },
        production: {
          circuit_breakers_open: openBreakers?.length || 0,
          slo_breaches: sloBreaches?.length || 0,
          autopilot_paused_orgs: autopilotPaused?.length || 0,
          version_mismatch_clients: 0, // TODO: track from version check failures
          safe_mode_enabled: safeMode,
          guardian_mode: guardianMode,
        },
      },
      { status: httpStatus }
    )
  } catch (error: any) {
    clearTimeout(globalTimeoutId)
    const totalDuration = Date.now() - startTime

    // Log timeout in dev
    if (process.env.NODE_ENV === 'development') {
      console.error('[Health Check] Global timeout:', error.message)
    }

    return NextResponse.json(
      {
        status: 'error',
        timestamp: new Date().toISOString(),
        duration: totalDuration,
        error: error.message || 'Health check failed',
        message: 'Health check timed out. Some services may be unavailable.',
      },
      { status: 503 }
    )
  }
}
