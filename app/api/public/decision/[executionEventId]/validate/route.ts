/**
 * PUBLIC DECISION VALIDATION — Cache Validation Mode
 * 
 * GET /api/public/decision/[executionEventId]/validate
 * 
 * Conditional validation endpoint for cache validation.
 * Supports If-Decision-Match and If-Decision-Not-Before headers.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { getExecutionEvent } from '@/lib/anchor/event-identity'
import { computeCounterpartyCompatibility } from '@/lib/compatibility/compute'
import { computeMirrorSafety } from '@/lib/gravity/coordination'
import { deriveOrgFingerprint } from '@/lib/reputation/compute'
import { deriveCounterpartyFingerprint } from '@/lib/enrollment/encounter-tracking'
import { computeDecisionProfile } from '@/lib/decision/engine'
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

    // Get conditional headers
    const ifDecisionMatch = request.headers.get('If-Decision-Match')
    const ifDecisionNotBefore = request.headers.get('If-Decision-Not-Before')

    // Get counterparty fingerprint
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

    // Get consistency
    let consistency = 0.8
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

    // Compute current decision profile
    const decisionProfile = await computeDecisionProfile(
      supabase,
      ev.organization_id,
      counterpartyFingerprint ?? null,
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

    const headers = new Headers()
    headers.set(PROTOCOL_VERSION_HEADER, PROTOCOL_VERSION)
    headers.set(PROTOCOL_SEMANTICS_HEADER, PROTOCOL_SEMANTICS)
    headers.set(PROTOCOL_STABILITY_HEADER, PROTOCOL_STABILITY)
    headers.set('X-ExecutionOS-Decision', decisionProfile.decision)
    headers.set('X-ExecutionOS-Confidence', String(decisionProfile.confidence))
    headers.set('X-ExecutionOS-TTL', String(decisionProfile.recommended_ttl_seconds))

    // Check If-Decision-Match
    if (ifDecisionMatch && decisionProfile.decision === ifDecisionMatch) {
      // Decision matches → 304 Not Changed
      return new NextResponse(null, {
        status: 304,
        headers,
      })
    }

    // Check If-Decision-Not-Before
    if (ifDecisionNotBefore) {
      const notBeforeTime = new Date(ifDecisionNotBefore).getTime()
      const eventTime = new Date(ev.event_timestamp || ev.created_at).getTime()
      
      if (eventTime >= notBeforeTime) {
        // Event is newer → 200 New
        return NextResponse.json(decisionProfile, {
          status: 200,
          headers,
        })
      } else {
        // Event is older → 304 Not Changed
        return new NextResponse(null, {
          status: 304,
          headers,
        })
      }
    }

    // Check if decision downgraded (e.g., accept → accept_with_monitoring)
    if (ifDecisionMatch) {
      const decisionRank: Record<string, number> = {
        reject: 0,
        verify_manually: 1,
        accept_with_monitoring: 2,
        accept: 3,
      }
      const currentRank = decisionRank[decisionProfile.decision] ?? 0
      const requestedRank = decisionRank[ifDecisionMatch] ?? 0

      if (currentRank < requestedRank) {
        // Decision downgraded → 409 Changed
        return NextResponse.json(
          {
            error: 'Decision downgraded',
            previous_decision: ifDecisionMatch,
            current_decision: decisionProfile.decision,
            decision_profile: decisionProfile,
          },
          {
            status: 409,
            headers,
          }
        )
      }
    }

    // Default: 200 New
    return NextResponse.json(decisionProfile, {
      status: 200,
      headers,
    })
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Internal error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
