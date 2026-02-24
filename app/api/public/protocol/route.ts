/**
 * PUBLIC PROTOCOL — Machine-readable protocol specification
 */

import { NextResponse } from 'next/server'

export const ROUTE_CLASS = 'EVIDENCE_INFRA' as const
export const dynamic = 'force-dynamic'

export async function GET() {
  return NextResponse.json(
    {
      reference_version: '1',
      compatibility_version: '1',
      behavior_modes: ['observe', 'assist', 'rely', 'delegate'],
      headers: {
        'X-ExecutionOS-Behavior': 'observe | assist | rely | delegate',
        'X-ExecutionOS-Authority': 'advisory | authoritative',
        'X-ExecutionOS-Consistency': '0-100',
        'X-ExecutionOS-Ext-Version': 'semver',
        'X-ExecutionOS-Ext-Proto': 'protocol version',
        'X-ExecutionOS-Min-Ext-Version': 'minimum required extension version',
        'X-ExecutionOS-Mirror': 'true',
        'X-ExecutionOS-Mirror-Version': 'mirror worker version',
      },
      reference_format: 'executionos://ref/v1/[executionEventId]',
      propagation_modes: ['echo', 'summary', 'strict'],
      coordination_levels: ['none', 'observing', 'mirroring', 'synchronized'],
    },
    {
      headers: {
        'Cache-Control': 'public, max-age=3600',
        'Content-Type': 'application/json',
      },
    }
  )
}
