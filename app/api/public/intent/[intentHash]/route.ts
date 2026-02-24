/**
 * PUBLIC — Pre-execution intent broadcast endpoint.
 * Returns intent details without PII.
 */

import { NextRequest, NextResponse } from 'next/server'
import { getIntentByHash } from '@/lib/coordination/intent-broadcast'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EVIDENCE_INFRA' as const
export const dynamic = 'force-dynamic'

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ intentHash: string }> }
) {
  try {
    const { intentHash } = await params
    const intent = await getIntentByHash(intentHash)

    if (!intent) {
      return NextResponse.json(
        { found: false, message: 'Intent not found or expired' },
        { status: 404, headers: { 'Cache-Control': 'public, max-age=60' } }
      )
    }

    // Return intent without PII
    return NextResponse.json(
      {
        found: true,
        intent_hash: intent.intentHash,
        organization_fingerprint: intent.organizationFingerprint,
        subject_type: intent.subjectType,
        subject_fingerprint: intent.subjectFingerprint,
        desired_state: intent.desiredState,
        initiating_behavior_mode: intent.initiatingBehaviorMode,
        expires_at: intent.expiresAt,
        confidence_level: intent.confidenceLevel,
        coordination_preference: intent.coordinationPreference,
        created_at: intent.createdAt,
      },
      {
        headers: {
          'Cache-Control': 'public, max-age=60',
          'Content-Type': 'application/json',
        },
      }
    )
  } catch (e) {
    console.error('[Public intent]', e)
    return NextResponse.json(
      { error: 'Failed to retrieve intent', message: (e as Error).message },
      { status: 500 }
    )
  }
}
