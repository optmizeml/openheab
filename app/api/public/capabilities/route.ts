/**
 * PUBLIC CAPABILITIES — Capability discovery endpoint
 * 
 * GET /api/public/capabilities
 * 
 * Returns what external systems can rely on from ExecutionOS.
 * No auth required, cacheable.
 */

import { NextResponse } from 'next/server'
import {
  PROTOCOL_VERSION,
  PROTOCOL_SEMANTICS,
  PROTOCOL_STABILITY,
  PROTOCOL_VERSION_HEADER,
  PROTOCOL_SEMANTICS_HEADER,
  PROTOCOL_STABILITY_HEADER,
} from '@/lib/protocol/version'

export const ROUTE_CLASS = 'EVIDENCE_INFRA' as const
export const dynamic = 'force-dynamic'

export async function GET() {
  const capabilities = {
    protocol_version: PROTOCOL_VERSION,
    supports_mirroring: true,
    supports_preconfirmation: true,
    supports_coordination_signals: true,
    supports_reference_embedding: true,
    supports_intent_resolution: true,
    max_clock_skew_seconds: 300, // 5 minutes
  }

  return NextResponse.json(capabilities, {
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=300',
      [PROTOCOL_VERSION_HEADER]: PROTOCOL_VERSION,
      [PROTOCOL_SEMANTICS_HEADER]: PROTOCOL_SEMANTICS,
      [PROTOCOL_STABILITY_HEADER]: PROTOCOL_STABILITY,
    },
  })
}
