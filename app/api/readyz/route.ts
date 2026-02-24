/**
 * Readiness endpoint — includes dependency checks (DB, env, connectors).
 * Used by deploy automation and load balancers.
 */

import { NextResponse } from 'next/server'
import { runFastHealthChecks } from '@/lib/validation/fast-health-check'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

const TOTAL_TIMEOUT = 3000

export async function GET() {
  const start = Date.now()
  const controller = new AbortController()
  const t = setTimeout(() => controller.abort(), TOTAL_TIMEOUT)
  try {
    const result = await Promise.race([
      runFastHealthChecks(),
      new Promise<never>((_, reject) => {
        controller.signal.addEventListener('abort', () => reject(new Error('readyz timeout')))
      }),
    ])
    clearTimeout(t)
    const duration = Date.now() - start
    const ok = result.status !== 'fail'
    return NextResponse.json(
      {
        ready: ok,
        status: result.status,
        duration,
        checks: result.checks.map((c) => ({
          name: c.name,
          status: c.status,
          duration: c.duration,
          ...(c.error && { error: c.error }),
        })),
      },
      { status: ok ? 200 : 503 }
    )
  } catch (e: any) {
    clearTimeout(t)
    return NextResponse.json(
      { ready: false, error: e?.message || 'readyz failed', duration: Date.now() - start },
      { status: 503 }
    )
  }
}
