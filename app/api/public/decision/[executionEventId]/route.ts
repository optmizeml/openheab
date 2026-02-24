/**
 * PUBLIC DECISION — Decision Profiles Endpoint
 * 
 * GET /api/public/decision/[executionEventId]
 * 
 * Returns single decision answer for external systems.
 * Primary machine endpoint for passive integration.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { getExecutionEvent } from '@/lib/anchor/event-identity'
import { computeCounterpartyCompatibility } from '@/lib/compatibility/compute'
import { computeMirrorSafety } from '@/lib/gravity/coordination'
import { computeOperationalReputation, deriveOrgFingerprint } from '@/lib/reputation/compute'
import { deriveCounterpartyFingerprint } from '@/lib/enrollment/encounter-tracking'
import { computeDecisionProfile, computeDependencyLevel } from '@/lib/decision/engine'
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

    const ev = eventResult.event as any
    const supabase = createServiceClient()

    // Get counterparty fingerprint from referer
    let counterpartyFingerprint: string | null = null
    try {
      const referer = request.headers.get('referer') || request.headers.get('referrer')
      if (referer) {
        counterpartyFingerprint = deriveCounterpartyFingerprint({
          referrerDomain: new URL(referer).hostname,
        })
      }
    } catch {
      // No counterparty
    }

    // Get behavior mode
    const behaviorMode = counterpartyFingerprint && ev.organization_id
      ? await computeCounterpartyCompatibility(supabase, ev.organization_id, counterpartyFingerprint)
      : 'observe'

    // Get mirror safety
    let mirrorSafe = false
    let mirrorConfidence = 0
    if (counterpartyFingerprint && ev.organization_id) {
      const mirrorSafety = await computeMirrorSafety(supabase, ev.organization_id, counterpartyFingerprint)
      mirrorSafe = mirrorSafety.mirror_safe
      mirrorConfidence = mirrorSafety.mirror_confidence
    }

    // Get consistency (temporal accuracy)
    let consistency = 0.8 // Default
    if (ev.organization_id) {
      const orgFingerprint = deriveOrgFingerprint(ev.organization_id)
      const { data: cached } = await supabase
        .from('org_reputation_cache')
        .select('payload_json')
        .eq('org_fingerprint', orgFingerprint)
        .maybeSingle()

      if (cached?.payload_json) {
        const rep = cached.payload_json as { reliability?: { temporal_accuracy?: number } }
        consistency = rep.reliability?.temporal_accuracy ?? 0.8
      }
    }

    // Check for conflicts
    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
    const { data: conflicts } = await supabase
      .from('execution_events')
      .select('id')
      .eq('organization_id', ev.organization_id)
      .gte('created_at', since24h)
      .or('event_type.ilike.%conflict%,state.eq.conflict')
      .limit(1)

    const hasConflict = (conflicts?.length ?? 0) > 0

    // Compute decision profile
    const decisionProfile = await computeDecisionProfile(
      supabase,
      ev.organization_id,
      counterpartyFingerprint,
      {
        finality_level: ev.finality_level,
        canonical: ev.canonical === true,
        mirror_safe: mirrorSafe,
        mirror_confidence: mirrorConfidence,
      },
      behaviorMode,
      consistency,
      hasConflict
    )

    return NextResponse.json(decisionProfile, {
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'public, max-age=60',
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
