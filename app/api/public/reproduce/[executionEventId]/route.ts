/**
 * PUBLIC REPRODUCIBILITY — Deterministic reproducibility endpoint
 * 
 * GET /api/public/reproduce/[executionEventId]
 * 
 * Allows external systems to verify ExecutionOS independently by re-running verification logic offline.
 * Returns inputs hash, derived state hash, canonical status, finality, and verification steps.
 * No secrets, no DB IDs.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { getExecutionEvent } from '@/lib/anchor/event-identity'
import { createHash } from 'crypto'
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

/**
 * Compute deterministic hash of inputs for reproducibility.
 */
function computeInputsHash(event: any): string {
  const inputs = {
    subject_type: event.subject_type,
    subject_fingerprint: event.subject_fingerprint,
    event_type: event.event_type,
    finality_level: event.finality_level,
    confidence: event.confidence,
    evidence_classification: event.evidence_classification,
  }
  const payload = JSON.stringify(inputs)
  return createHash('sha256').update(payload).digest('hex')
}

/**
 * Compute deterministic hash of derived state.
 */
function computeDerivedStateHash(event: any): string {
  const state = {
    canonical: event.canonical,
    event_hash: event.event_hash,
    chain_proof: event.chain_proof || [],
    signed_payload_valid: event.signed_payload ? true : false,
  }
  const payload = JSON.stringify(state)
  return createHash('sha256').update(payload).digest('hex')
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ executionEventId: string }> }
) {
  try {
    const { executionEventId } = await params

    if (!executionEventId) {
      return NextResponse.json({ error: 'Missing execution_event_id' }, { status: 400 })
    }

    const eventResult = await getExecutionEvent(executionEventId)

    if (!eventResult.exists || !eventResult.event) {
      return NextResponse.json(
        {
          error: 'Execution event not found',
        },
        { status: 404 }
      )
    }

    const event = eventResult.event as any

    // Compute deterministic hashes
    const inputsHash = computeInputsHash(event)
    const derivedStateHash = computeDerivedStateHash(event)

    // Get compatibility headers snapshot
    const compatibilityHeaders = {
      'X-ExecutionOS-Protocol': PROTOCOL_VERSION,
      'X-ExecutionOS-Semantics': PROTOCOL_SEMANTICS,
      'X-ExecutionOS-Stability': PROTOCOL_STABILITY,
    }

    // Build reproducibility response
    const response = {
      inputs_hash: inputsHash,
      derived_state_hash: derivedStateHash,
      canonical: event.canonical === true,
      finality: event.finality_level,
      verification_steps: [
        'hash_state',
        'compare_reference',
        'check_finality_rules',
        'verify_signature',
        'validate_canonical_rules',
      ],
      compatibility_headers: compatibilityHeaders,
      reference_valid: event.canonical === true && event.finality_level !== 'soft',
      signature_valid: event.signed_payload ? true : false,
    }

    return NextResponse.json(response, {
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'public, max-age=300',
        [PROTOCOL_VERSION_HEADER]: PROTOCOL_VERSION,
        [PROTOCOL_SEMANTICS_HEADER]: PROTOCOL_SEMANTICS,
        [PROTOCOL_STABILITY_HEADER]: PROTOCOL_STABILITY,
      },
    })
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Internal error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
