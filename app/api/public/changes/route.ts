/**
 * PUBLIC CHANGES — Webhookless Change Detection
 * 
 * GET /api/public/changes?since=<cursor>
 * 
 * Returns minimal feed of state changes.
 * Pull-based change awareness - no subscriptions required.
 * Cursor = timestamp (ISO 8601).
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { computeDecisionProfile, computeDependencyLevel } from '@/lib/decision/engine'
import { computeCounterpartyCompatibility } from '@/lib/compatibility/compute'
import { computeMirrorSafety } from '@/lib/gravity/coordination'
import { deriveOrgFingerprint } from '@/lib/reputation/compute'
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

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const sinceParam = searchParams.get('since')

    // Parse cursor (timestamp)
    let since: Date
    if (sinceParam) {
      since = new Date(sinceParam)
      if (isNaN(since.getTime())) {
        return NextResponse.json({ error: 'Invalid since parameter (must be ISO 8601 timestamp)' }, { status: 400 })
      }
    } else {
      // Default: last hour
      since = new Date(Date.now() - 60 * 60 * 1000)
    }

    const supabase = createServiceClient()

    // Get changed execution events
    const { data: events } = await supabase
      .from('execution_events')
      .select('execution_event_id, finality_level, canonical, created_at, updated_at, organization_id')
      .gte('updated_at', since.toISOString())
      .order('updated_at', { ascending: false })
      .limit(100)

    if (!events || events.length === 0) {
      return NextResponse.json([], {
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'public, max-age=60',
          [PROTOCOL_VERSION_HEADER]: PROTOCOL_VERSION,
          [PROTOCOL_SEMANTICS_HEADER]: PROTOCOL_SEMANTICS,
          [PROTOCOL_STABILITY_HEADER]: PROTOCOL_STABILITY,
        },
      })
    }

    // Build minimal feed with decisions
    const changes = await Promise.all(
      events.map(async (event: any) => {
        // Compute decision for this event (simplified - no counterparty)
        const behaviorMode = 'observe' // Default when no counterparty
        const mirrorSafe = false
        const mirrorConfidence = 0

        // Get consistency
        let consistency = 0.8
        if (event.organization_id) {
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

        const decisionProfile = await computeDecisionProfile(
          supabase,
          event.organization_id,
          null, // No counterparty for changes feed
          {
            finality_level: event.finality_level,
            canonical: event.canonical === true,
            mirror_safe: mirrorSafe,
            mirror_confidence: mirrorConfidence,
          },
          behaviorMode,
          consistency,
          hasConflict
        )

        return {
          id: event.execution_event_id,
          decision: decisionProfile.decision,
          finality: event.finality_level,
          updated_at: event.updated_at || event.created_at,
        }
      })
    )

    return NextResponse.json(changes, {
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
