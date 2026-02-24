/**
 * PUBLIC RECEIPT — Evidence infrastructure (EVIDENCE_INFRA)
 * GET /api/public/receipt/[receiptHash]
 * Accepts receipt hash (artifact_hash) or execution_event_id.
 * Returns minimal receipt verification payload: state/finality/reliance/canonical, verify links, signature validity.
 * No PII, no amounts, no cookies, no tracking.
 */

import { NextRequest, NextResponse } from 'next/server'
import { getPublicReceiptPayload } from '@/lib/public-receipt'
import { createServiceClient } from '@/lib/supabase/service'
import { computeCounterpartyCompatibility, computeCompatibilityContract } from '@/lib/compatibility/compute'
import { isSharedReferenceState } from '@/lib/gravity/coordination'
import { computeOperationalReputation, deriveOrgFingerprint } from '@/lib/reputation/compute'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'
import {
  PROTOCOL_VERSION,
  PROTOCOL_SEMANTICS,
  PROTOCOL_STABILITY,
  PROTOCOL_VERSION_HEADER,
  PROTOCOL_SEMANTICS_HEADER,
  PROTOCOL_STABILITY_HEADER,
} from '@/lib/protocol/version'

export const ROUTE_CLASS = 'EVIDENCE_INFRA' as const

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ receiptHash: string }> }
) {
  try {
    const { receiptHash } = await params
    const raw = decodeURIComponent(receiptHash?.trim() ?? '')
    
    // Check cache first
    const { getCachedReceipt, setCachedReceipt } = await import('@/lib/cache/public-endpoint-cache')
    const cached = getCachedReceipt(raw)
    if (cached) {
      return NextResponse.json(cached, {
        headers: {
          'Cache-Control': 'public, max-age=300',
          'X-Cache': 'HIT',
          [PROTOCOL_VERSION_HEADER]: PROTOCOL_VERSION,
          [PROTOCOL_SEMANTICS_HEADER]: PROTOCOL_SEMANTICS,
          [PROTOCOL_STABILITY_HEADER]: PROTOCOL_STABILITY,
        },
      })
    }
    
    const payload = await getPublicReceiptPayload(raw)
    if (!payload.found) {
      return NextResponse.json(
        { found: false, message: payload.message ?? 'Not found' },
        { status: 404, headers: { 'Cache-Control': 'public, max-age=60' } }
      )
    }

    const headers = new Headers()
    headers.set('Cache-Control', 'public, max-age=300')

    // DNEL: Add compatibility headers if execution_event_id available
    if (payload.execution_event_id) {
      try {
        const supabase = createServiceClient()
        const { data: event } = await supabase
          .from('execution_events')
          .select('organization_id')
          .eq('execution_event_id', payload.execution_event_id)
          .maybeSingle()

        if (event?.organization_id) {
          // Get counterparty fingerprint from referer
          let counterpartyFingerprint: string | null = null
          try {
            const referer = request.headers.get('referer')
            if (referer) {
              const { deriveCounterpartyFingerprint } = await import('@/lib/enrollment/encounter-tracking')
              counterpartyFingerprint = deriveCounterpartyFingerprint({
                referrerDomain: new URL(referer).hostname,
              })
            }
          } catch {
            // No referer
          }

          if (counterpartyFingerprint) {
            const compatibilityMode = await computeCounterpartyCompatibility(
              supabase,
              event.organization_id,
              counterpartyFingerprint
            )
            headers.set('X-ExecutionOS-Behavior', compatibilityMode)
            const authority = compatibilityMode === 'delegate' || compatibilityMode === 'rely' ? 'authoritative' : 'advisory'
            headers.set('X-ExecutionOS-Authority', authority)

            const shared = await isSharedReferenceState(supabase, event.organization_id, counterpartyFingerprint)
            headers.set('X-ExecutionOS-Reference-State', shared ? 'shared' : 'unilateral')
          }

          // Get reputation for consistency and reference headers
          const orgFingerprint = deriveOrgFingerprint(event.organization_id)
          const { data: cached } = await supabase
            .from('org_reputation_cache')
            .select('payload_json')
            .eq('org_fingerprint', orgFingerprint)
            .maybeSingle()

          if (cached?.payload_json) {
            const rep = cached.payload_json as {
              reliability?: { temporal_accuracy?: number }
              derived_status?: string
            }
            const consistency = rep.reliability?.temporal_accuracy ?? 0
            headers.set('X-ExecutionOS-Consistency', String(Math.round(consistency * 10000) / 100))

            if (rep.derived_status === 'operational_backbone') {
              headers.set('X-ExecutionOS-Reference', 'backbone')
            } else if (rep.derived_status === 'highly_stable') {
              headers.set('X-ExecutionOS-Reference', 'stable')
            }
          }

          // Get compatibility contract for body
          const contract = await computeCompatibilityContract(supabase, event.organization_id)
          ;(payload as any).compatibility_contract = {
            behavior_mode: contract.behavior_mode,
            authority: contract.behavior_mode === 'delegate' || contract.behavior_mode === 'rely' ? 'authoritative' : 'advisory',
            consistency: Math.round(contract.guarantees.temporal_stability * 10000) / 100,
            valid_for_seconds: contract.validity_window_seconds,
          }
        }
      } catch {
        // best-effort
      }
    }

    // ACL: Add intent advertisement headers if active intent exists
    try {
      if (payload.execution_event_id) {
        const service = createServiceClient()
        const { data: eventRow } = await service
          .from('execution_events')
          .select('subject_type, subject_fingerprint, organization_id')
          .eq('execution_event_id', payload.execution_event_id)
          .maybeSingle()

        if (eventRow?.subject_type && eventRow?.subject_fingerprint) {
          const { getActiveIntentsForSubject } = await import('@/lib/coordination/intent-broadcast')
          const { generateCoordinationSignal, getCoordinationPreferenceHeader, getConflictRiskHeader } = await import('@/lib/coordination/signal')
          const { deriveOrgFingerprint } = await import('@/lib/reputation/compute')
          
          const activeIntents = await getActiveIntentsForSubject(eventRow.subject_type, eventRow.subject_fingerprint)
          const currentIntent = eventRow.organization_id
            ? activeIntents.find((i) => i.organizationFingerprint === deriveOrgFingerprint(eventRow.organization_id))
            : null
          
          if (currentIntent) {
            const baseUrl = process.env.NEXT_PUBLIC_APP_URL || process.env.VERCEL_URL || 'https://app.executeos.com'
            headers.set('X-ExecutionOS-Intent', `${baseUrl}/api/public/intent/${currentIntent.intentHash}`)
            headers.set('X-ExecutionOS-Coordination', getCoordinationPreferenceHeader(currentIntent.coordinationPreference))
            
            const signal = await generateCoordinationSignal({
              subjectType: eventRow.subject_type,
              subjectFingerprint: eventRow.subject_fingerprint,
              currentIntentHash: currentIntent.intentHash,
              behaviorMode: currentIntent.initiatingBehaviorMode,
            })
            headers.set('X-ExecutionOS-Conflict-Risk', getConflictRiskHeader(signal.conflictLevel))
          }
        }
      }
    } catch {
      // best-effort
    }

    // Cache result
    setCachedReceipt(raw, payload)
    
    const responseHeaders = new Headers(headers)
    responseHeaders.set('X-Cache', 'MISS')
    responseHeaders.set(PROTOCOL_VERSION_HEADER, PROTOCOL_VERSION)
    responseHeaders.set(PROTOCOL_SEMANTICS_HEADER, PROTOCOL_SEMANTICS)
    responseHeaders.set(PROTOCOL_STABILITY_HEADER, PROTOCOL_STABILITY)
    return NextResponse.json(payload, { headers: responseHeaders })
  } catch (e) {
    console.error('[Public receipt]', e)
    return NextResponse.json(
      { error: 'Verification failed', message: (e as Error).message },
      { status: 500 }
    )
  }
}
