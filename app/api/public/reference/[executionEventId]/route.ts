/**
 * PUBLIC REFERENCE — Get execution reference (public, rate-limited)
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { checkPublicRateLimit, getClientIP, recordInvalidReferenceAttempt } from '@/lib/public/rate-limit'
import { getExecutionEvent } from '@/lib/anchor/event-identity'
import { getCachedReference, setCachedReference } from '@/lib/cache/public-endpoint-cache'
import { computeDecisionProfile } from '@/lib/decision/engine'
import { computeCounterpartyCompatibility } from '@/lib/compatibility/compute'
import { computeMirrorSafety } from '@/lib/gravity/coordination'
import { deriveOrgFingerprint } from '@/lib/reputation/compute'
import { deriveCounterpartyFingerprint } from '@/lib/enrollment/encounter-tracking'
import {
  PROTOCOL_VERSION,
  PROTOCOL_SEMANTICS,
  PROTOCOL_STABILITY,
  PROTOCOL_VERSION_HEADER,
  PROTOCOL_SEMANTICS_HEADER,
  PROTOCOL_STABILITY_HEADER,
} from '@/lib/protocol/version'
import { sanitizeResponse, assertNoLeak } from '@/lib/v12_3/data-integrity'

export const ROUTE_CLASS = 'EVIDENCE_INFRA' as const
export const dynamic = 'force-dynamic'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ executionEventId: string }> }
) {
  try {
    const { executionEventId } = await params
    
    // Rate limit check
    const ip = getClientIP(request)
    const rateLimitCheck = await checkPublicRateLimit('reference', ip)
    if (!rateLimitCheck.allowed) {
      return NextResponse.json(
        { error: 'Rate limited', error_code: 'RATE_LIMITED' },
        {
          status: 429,
          headers: {
            'Retry-After': String(rateLimitCheck.retryAfterSeconds || 60),
          },
        }
      )
    }

    const supabase = createServiceClient()

    // Check cache first
    const cached = getCachedReference(executionEventId)
    if (cached) {
      // Compute cache hint even for cached responses
      let invalidateAfter = 60
      try {
        const eventResult = await getExecutionEvent(executionEventId)
        if (eventResult.exists && eventResult.event) {
          const event = eventResult.event as any
          let counterpartyFingerprint: string | null = null
          try {
            const referer = request.headers.get('referer')
            if (referer) {
              counterpartyFingerprint = deriveCounterpartyFingerprint({
                referrerDomain: new URL(referer).hostname,
              })
            }
          } catch {}

          if (event.organization_id) {
            const behaviorMode = counterpartyFingerprint
              ? await computeCounterpartyCompatibility(supabase, event.organization_id, counterpartyFingerprint)
              : 'observe'

            let mirrorSafe = false
            let mirrorConfidence = 0
            if (counterpartyFingerprint) {
              const mirrorSafety = await computeMirrorSafety(supabase, event.organization_id, counterpartyFingerprint)
              mirrorSafe = mirrorSafety.mirror_safe
              mirrorConfidence = mirrorSafety.mirror_confidence
            }

            let consistency = 0.8
            const orgFingerprint = deriveOrgFingerprint(event.organization_id)
            const { data: cachedRep } = await supabase
              .from('org_reputation_cache')
              .select('payload_json')
              .eq('org_fingerprint', orgFingerprint)
              .maybeSingle()

            if (cachedRep?.payload_json) {
              const rep = cachedRep.payload_json as { reliability?: { temporal_accuracy?: number } }
              consistency = rep.reliability?.temporal_accuracy ?? 0.8
            }

            const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
            const { data: conflicts } = await supabase
              .from('execution_events')
              .select('id')
              .eq('organization_id', event.organization_id)
              .gte('created_at', since24h)
              .or('event_type.ilike.%conflict%,state.eq.conflict')
              .limit(1)

            const hasConflict = (conflicts?.length ?? 0) > 0

            const decisionProfile = await computeDecisionProfile(
              supabase,
              event.organization_id,
              counterpartyFingerprint ?? null,
              {
                finality_level: event.finality_level || 'soft',
                canonical: event.canonical === true,
                mirror_safe: mirrorSafe,
                mirror_confidence: mirrorConfidence,
              },
              behaviorMode,
              consistency,
              hasConflict
            )

            invalidateAfter = decisionProfile.recommended_ttl_seconds
          }
        }
      } catch {
        // Use default
      }

      const body = sanitizeResponse(cached as Record<string, unknown>)
      assertNoLeak(body)
      return NextResponse.json(body, {
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'public, max-age=60',
          'X-Cache': 'HIT',
          [PROTOCOL_VERSION_HEADER]: PROTOCOL_VERSION,
          [PROTOCOL_SEMANTICS_HEADER]: PROTOCOL_SEMANTICS,
          [PROTOCOL_STABILITY_HEADER]: PROTOCOL_STABILITY,
          'X-ExecutionOS-Invalidate-After': String(invalidateAfter),
        },
      })
    }

    // Fetch reference (try execution_events first, then feed_events)
    const eventResult = await getExecutionEvent(executionEventId)
    
    if (!eventResult.exists || !eventResult.event) {
      // Fallback to feed_events
      const { data: feedEvent } = await supabase
        .from('execution_feed_events')
        .select('id, human_summary, status, created_at, execution_event_id, receipt_hash')
        .eq('execution_event_id', executionEventId)
        .maybeSingle()

      if (!feedEvent) {
        // Record invalid reference attempt
        await recordInvalidReferenceAttempt(ip, executionEventId)
        return NextResponse.json(
          { error: 'Reference not found', error_code: 'NOT_FOUND' },
          { status: 404 }
        )
      }

      const receiptHash = feedEvent.receipt_hash || null
      const result = {
        execution_event_id: executionEventId,
        subject: { type: 'task', summary: feedEvent.human_summary || 'Execution' },
        finality_level: 'soft',
        canonical: false,
        confidence: 0,
        created_at: feedEvent.created_at,
        human_summary: feedEvent.human_summary,
        status: feedEvent.status,
        receipt_hash: receiptHash,
        verify_url: `${process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000'}/public/receipt/${receiptHash || executionEventId}`,
      }
      setCachedReference(executionEventId, result)
      const bodyFeed = sanitizeResponse(result as Record<string, unknown>)
      assertNoLeak(bodyFeed)
      return NextResponse.json(bodyFeed, {
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'public, max-age=60',
          'X-Cache': 'MISS',
          [PROTOCOL_VERSION_HEADER]: PROTOCOL_VERSION,
          [PROTOCOL_SEMANTICS_HEADER]: PROTOCOL_SEMANTICS,
          [PROTOCOL_STABILITY_HEADER]: PROTOCOL_STABILITY,
        },
      })
    }

    // Return from execution_events (more authoritative)
    const event = eventResult.event as any
    
    // PEIL: Compute cache invalidation hint
    let invalidateAfter = 60 // Default: 1 minute
    try {
      // Get counterparty fingerprint
      let counterpartyFingerprint: string | null = null
      try {
        const referer = request.headers.get('referer')
        if (referer) {
          counterpartyFingerprint = deriveCounterpartyFingerprint({
            referrerDomain: new URL(referer).hostname,
          })
        }
      } catch {
        // No counterparty
      }

      if (event.organization_id) {
        const behaviorMode = counterpartyFingerprint
          ? await computeCounterpartyCompatibility(supabase, event.organization_id, counterpartyFingerprint)
          : 'observe'

        // Get mirror safety
        let mirrorSafe = false
        let mirrorConfidence = 0
        if (counterpartyFingerprint) {
          const mirrorSafety = await computeMirrorSafety(supabase, event.organization_id, counterpartyFingerprint)
          mirrorSafe = mirrorSafety.mirror_safe
          mirrorConfidence = mirrorSafety.mirror_confidence
        }

        // Get consistency
        let consistency = 0.8
        const orgFingerprint = deriveOrgFingerprint(event.organization_id)
        const { data: cached } = await supabase
          .from('org_reputation_cache')
          .select('payload_json')
          .eq('org_fingerprint', orgFingerprint)
          .maybeSingle()

        if (cached?.payload_json) {
          const rep = cached.payload_json as { reliability?: { temporal_accuracy?: number } }
          consistency = rep.reliability?.temporal_accuracy ?? 0.8
        }

        // Check for conflicts
        const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
        const { data: conflicts } = await supabase
          .from('execution_events')
          .select('id')
          .eq('organization_id', event.organization_id)
          .gte('created_at', since24h)
          .or('event_type.ilike.%conflict%,state.eq.conflict')
          .limit(1)

        const hasConflict = (conflicts?.length ?? 0) > 0

        // Compute decision profile to get recommended TTL
        const decisionProfile = await computeDecisionProfile(
          supabase,
          event.organization_id,
          counterpartyFingerprint ?? null,
          {
            finality_level: event.finality_level || 'soft',
            canonical: event.canonical === true,
            mirror_safe: mirrorSafe,
            mirror_confidence: mirrorConfidence,
          },
          behaviorMode,
          consistency,
          hasConflict
        )

        invalidateAfter = decisionProfile.recommended_ttl_seconds
      }
    } catch {
      // Use default if computation fails
    }

    const finalityLevel = event.finality_level || 'soft'
    const result = {
      execution_event_id: executionEventId,
      subject: {
        type: event.subject_type || 'task',
        summary: event.human_summary || `Execution event ${executionEventId.slice(0, 8)}`,
      },
      finality_level: finalityLevel,
      finality: finalityLevel,
      canonical: event.canonical === true,
      confidence: 0,
      reliance: event.reliance_level || 'advisory',
      behavior_mode: 'observe',
      human_summary: `Execution event ${executionEventId.slice(0, 8)}`,
      status: 'executed',
      created_at: event.created_at || new Date().toISOString(),
      receipt_hash: event.receipt_hash || null,
      verify_url: `${process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000'}/public/receipt/${event.receipt_hash || executionEventId}`,
    }
    setCachedReference(executionEventId, result)
    const bodyOut = sanitizeResponse(result as Record<string, unknown>)
    assertNoLeak(bodyOut)
    const responseHeaders = new Headers({
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=60',
      'X-Cache': 'MISS',
      [PROTOCOL_VERSION_HEADER]: PROTOCOL_VERSION,
      [PROTOCOL_SEMANTICS_HEADER]: PROTOCOL_SEMANTICS,
      [PROTOCOL_STABILITY_HEADER]: PROTOCOL_STABILITY,
      'X-ExecutionOS-Invalidate-After': String(invalidateAfter),
    })
    return NextResponse.json(bodyOut, {
      headers: responseHeaders,
    })
  } catch {
    return NextResponse.json(
      { error: 'Unavailable' },
      { status: 500, headers: { 'Cache-Control': 'public, max-age=300' } }
    )
  }
}
