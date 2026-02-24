/**
 * ExecutionOS v2.5 — Public infrastructure signal. EVIDENCE_INFRA. Maturity signal.
 */

import { NextResponse } from 'next/server'

export const ROUTE_CLASS = 'EVIDENCE_INFRA' as const
export const dynamic = 'force-dynamic'
export const revalidate = 3600

export async function GET() {
  return NextResponse.json(
    {
      replayable: true,
      append_only: true,
      deterministic: true,
      policy_stable: true,
      standard_version: '2.5',
    },
    {
      headers: {
        'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=7200',
        'X-ExecutionOS-Infrastructure-Version': '2.5',
      },
    }
  )
}
