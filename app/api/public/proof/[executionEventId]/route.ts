/**
 * PUBLIC PROOF — Alias of verify/event for sharing (EVIDENCE_INFRA)
 * GET /api/public/proof/:executionEventId — same payload as verify/event, compact-friendly, no auth.
 */

import { NextRequest, NextResponse } from 'next/server'
import { getExecutionEvent, verifySignedPayload, getLinkedRecords } from '@/lib/anchor/event-identity'
import { getRelianceLevel } from '@/lib/reliance/reliance-engine'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EVIDENCE_INFRA' as const

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ executionEventId: string }> }
) {
  try {
    const { executionEventId } = await params

    if (!executionEventId) {
      return NextResponse.json({ error: 'Missing execution_event_id' }, { status: 400 })
    }

    const event = await getExecutionEvent(executionEventId)

    if (!event.exists || !event.event) {
      return NextResponse.json(
        { exists: false, message: 'Execution event not found' },
        { status: 404 }
      )
    }

    const signatureVerification = event.event.signed_payload
      ? verifySignedPayload(event.event.signed_payload)
      : { valid: false }

    const linkedRecords = await getLinkedRecords(executionEventId).catch(() => [])
    const relianceLevel = await getRelianceLevel(executionEventId)
    const { computeRelianceRisk } = await import('@/lib/reliance/reliance-engine')
    const relianceRisk = relianceLevel ? computeRelianceRisk(relianceLevel) : 0

    const payload = {
      exists: true,
      execution_event_id: event.event.execution_event_id,
      event_type: event.event.event_type,
      subject: {
        type: event.event.subject_type,
        fingerprint: event.event.subject_fingerprint,
      },
      settlement_finality: event.event.finality_level,
      confidence: event.event.confidence,
      timestamp: event.event.event_timestamp,
      hash_proof: event.event.event_hash,
      chain_proof: event.event.chain_proof,
      signed_payload_valid: signatureVerification.valid,
      signed_payload: event.event.signed_payload,
      evidence_classification: event.event.evidence_classification,
      retention_guarantee_years: event.event.retention_guarantee_years,
      linked_records: linkedRecords,
      reliance_level: relianceLevel,
      reliance_risk: relianceRisk,
      reliance_window_expires_at: (event.event as any).reliance_window_expires_at ?? null,
    }

    return NextResponse.json(payload, {
      headers: {
        'Cache-Control': 'public, max-age=300',
      },
    })
  } catch (e) {
    console.error('[Public Proof] Failed:', e)
    return NextResponse.json(
      { error: 'Verification failed', message: (e as Error).message },
      { status: 500 }
    )
  }
}
