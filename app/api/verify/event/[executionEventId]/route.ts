/**
 * INSTITUTIONAL ANCHOR LAYER — Independent Verification Endpoint
 * GET /verify/event/{execution_event_id}
 * Public endpoint (no authentication) to verify historical operational outcomes.
 * Phase 26: When both sides have established handshake, event canonical, finality firm+:
 * return cached resolution immediately, skip secondary validation, set X-ExecutionOS-Fast-Path: bilateral.
 */

import { NextRequest, NextResponse } from 'next/server'
import { getExecutionEvent, verifySignedPayload, getLinkedRecords } from '@/lib/anchor/event-identity'
import { getRelianceLevel } from '@/lib/reliance/reliance-engine'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'
import { deriveCounterpartyFingerprint } from '@/lib/enrollment/encounter-tracking'
import { getHandshakeLevel } from '@/lib/network/handshakes'
import { getBehaviorMode } from '@/lib/network/behavior-modes'
import { predictFinalizationWindow } from '@/lib/network/finalization-predictor'
import { createClient } from '@/lib/supabase/server'
import { computeOperationalReputation, deriveOrgFingerprint } from '@/lib/reputation/compute'
import { createServiceClient } from '@/lib/supabase/service'
import type { OutcomePolicyContext } from '@/lib/policy/outcome-policy'
import { computeCounterpartyCompatibility } from '@/lib/compatibility/compute'
import { isSharedReferenceState, computeMirrorSafety } from '@/lib/gravity/coordination'
import { computeDecisionProfile, computeDependencyLevel } from '@/lib/decision/engine'
import {
  PROTOCOL_VERSION,
  PROTOCOL_SEMANTICS,
  PROTOCOL_STABILITY,
  PROTOCOL_VERSION_HEADER,
  PROTOCOL_SEMANTICS_HEADER,
  PROTOCOL_STABILITY_HEADER,
} from '@/lib/protocol/version'
import { explainExecution } from '@/lib/explanation'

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
        {
          exists: false,
          message: 'Execution event not found',
        },
        { status: 404 }
      )
    }

    const ev = event.event as any
    const isCanonical = ev.canonical === true
    const finality = ev.finality_level as string
    const isFirmOrIrreversible = finality === 'firm' || finality === 'irreversible'

    let fastPathBilateral = false
    let counterpartyFingerprint: string | undefined
    try {
      const referer = request.headers.get('referer') || request.headers.get('referrer')
      if (referer) {
        try {
          counterpartyFingerprint = deriveCounterpartyFingerprint({
            referrerDomain: new URL(referer).hostname,
          })
        } catch {
          // invalid referer
        }
      }
      if (
        counterpartyFingerprint &&
        isCanonical &&
        isFirmOrIrreversible &&
        ev.organization_id
      ) {
        const supabase = await createClient()
        const handshakeLevel = await getHandshakeLevel(
          supabase,
          ev.organization_id,
          counterpartyFingerprint
        )
        if (handshakeLevel === 'established') fastPathBilateral = true
      }
    } catch {
      // best-effort; continue without fast path
    }

    // Phase 28/29: Expected finalization and preparation window (when predictable)
    let expectedFinalizationSeconds: number | null = null
    let preparationWindow = false
    let preconfirmed = false
    try {
      if (counterpartyFingerprint && ev.organization_id && ev.subject_type) {
        const supabase = await createClient()
        const prediction = await predictFinalizationWindow(
          supabase,
          ev.organization_id,
          counterpartyFingerprint,
          ev.subject_type
        )
        if (prediction.predictable) {
          expectedFinalizationSeconds = prediction.expectedSeconds
          if (prediction.expectedSeconds < 600) preparationWindow = true
        }
        if (
          fastPathBilateral &&
          prediction.predictable &&
          (await getBehaviorMode(supabase, ev.organization_id, counterpartyFingerprint)) === 'delegated'
        ) {
          preconfirmed = true
        }
      }
    } catch {
      // best-effort
    }

    // Fast path: skip secondary validation layers and return resolution immediately
    let linkedRecords: Awaited<ReturnType<typeof getLinkedRecords>> = []
    let relianceLevel: Awaited<ReturnType<typeof getRelianceLevel>> = null
    if (!fastPathBilateral) {
      linkedRecords = await getLinkedRecords(executionEventId).catch(() => [])
      relianceLevel = await getRelianceLevel(executionEventId)
    }

    const { computeRelianceRisk } = await import('@/lib/reliance/reliance-engine')
    const relianceRisk = relianceLevel ? computeRelianceRisk(relianceLevel) : 0

    // SECTION 4: Verify signed payload for offline reliance (always; protocol truth)
    const signatureVerification = ev.signed_payload
      ? verifySignedPayload(ev.signed_payload)
      : { valid: false }

    const explanation = explainExecution({
      decisionCode: 'no_plan',
      reasonCode: null,
      operationalState: null,
      manualLoginRequired: false,
      whatHappened: isFirmOrIrreversible ? 'Outcome verified.' : 'Verification in progress.',
    })

    const body: Record<string, unknown> = {
      exists: true,
      execution_event_id: ev.execution_event_id,
      event_type: ev.event_type,
      subject: {
        type: ev.subject_type,
        fingerprint: ev.subject_fingerprint,
      },
      settlement_finality: ev.finality_level,
      confidence: ev.confidence,
      timestamp: ev.event_timestamp,
      hash_proof: ev.event_hash,
      chain_proof: ev.chain_proof,
      signed_payload_valid: signatureVerification.valid,
      signed_payload: ev.signed_payload,
      evidence_classification: ev.evidence_classification,
      retention_guarantee_years: ev.retention_guarantee_years,
      linked_records: linkedRecords,
      reliance_level: relianceLevel,
      reliance_risk: relianceRisk,
      reliance_window_expires_at: ev.reliance_window_expires_at ?? null,
      explanation: {
        what: explanation.what,
        why: explanation.why,
        next: explanation.next,
        responsibility: explanation.responsibility,
      },
    }
    if (expectedFinalizationSeconds != null) {
      body.expected_finalization_seconds = expectedFinalizationSeconds
    }
    if (preparationWindow) {
      body.preparation_window = true
    }

    const headers = new Headers()
    if (fastPathBilateral) {
      headers.set('X-ExecutionOS-Fast-Path', 'bilateral')
    }
    if (expectedFinalizationSeconds != null) {
      headers.set('X-ExecutionOS-Expected-Finalization', String(expectedFinalizationSeconds))
    }
    if (preconfirmed) {
      headers.set('X-ExecutionOS-Preconfirmed', 'true')
    }

    // Phase 40: Dependency transition — ≥20 fulfilled intents with same counterparty
    try {
      if (counterpartyFingerprint && ev.organization_id) {
        const supabaseDep = await createClient()
        const { count } = await supabaseDep
          .from('operational_intents')
          .select('id', { count: 'exact', head: true })
          .eq('organization_id', ev.organization_id)
          .eq('counterparty_fingerprint', counterpartyFingerprint)
          .eq('status', 'fulfilled')
        if ((count ?? 0) >= 20) headers.set('X-ExecutionOS-Dependency', 'established')
      }
    } catch {
      // best-effort
    }

    // External Trust: Reputation-based reference header
    try {
      if (ev.organization_id) {
        const serviceSupabase = createServiceClient()
        const orgFingerprint = deriveOrgFingerprint(ev.organization_id)
        const { data: cached } = await serviceSupabase
          .from('org_reputation_cache')
          .select('payload_json')
          .eq('org_fingerprint', orgFingerprint)
          .maybeSingle()
        
        if (cached?.payload_json) {
          const reputation = cached.payload_json as { derived_status?: string }
          if (reputation.derived_status === 'operational_backbone') {
            headers.set('X-ExecutionOS-Reference', 'backbone')
          } else if (reputation.derived_status === 'highly_stable') {
            headers.set('X-ExecutionOS-Reference', 'stable')
          }
        }
      }
    } catch {
      // best-effort
    }

    // ACL: Add intent advertisement headers if active intent exists
    try {
      if (ev.subject_type && ev.subject_fingerprint) {
        const { getActiveIntentsForSubject } = await import('@/lib/coordination/intent-broadcast')
        const { generateCoordinationSignal, getCoordinationPreferenceHeader, getConflictRiskHeader } = await import('@/lib/coordination/signal')
        const activeIntents = await getActiveIntentsForSubject(ev.subject_type, ev.subject_fingerprint)
        const currentIntent = activeIntents.find((i) => i.organizationFingerprint === deriveOrgFingerprint(ev.organization_id))
        
        if (currentIntent) {
          const baseUrl = process.env.NEXT_PUBLIC_APP_URL || process.env.VERCEL_URL || 'https://app.executeos.com'
          headers.set('X-ExecutionOS-Intent', `${baseUrl}/api/public/intent/${currentIntent.intentHash}`)
          headers.set('X-ExecutionOS-Coordination', getCoordinationPreferenceHeader(currentIntent.coordinationPreference))
          
          const signal = await generateCoordinationSignal({
            subjectType: ev.subject_type,
            subjectFingerprint: ev.subject_fingerprint,
            currentIntentHash: currentIntent.intentHash,
            behaviorMode: currentIntent.initiatingBehaviorMode,
          })
          headers.set('X-ExecutionOS-Conflict-Risk', getConflictRiskHeader(signal.conflictLevel))
          
          // Add coordination signal to body
          ;(body as any).coordination_signal = {
            signal: signal.signal,
            conflict_level: signal.conflictLevel,
            reason: signal.reason,
            recommended_delay_ms: signal.recommendedDelayMs,
            reservation_exists: signal.reservationExists,
          }
        }
      }
    } catch {
      // best-effort
    }

    // Autonomous Interoperability Layer: Compatibility headers
    try {
      if (ev.organization_id && counterpartyFingerprint) {
        const supabaseCompat = await createClient()
        const compatibilityMode = await computeCounterpartyCompatibility(
          supabaseCompat,
          ev.organization_id,
          counterpartyFingerprint
        )
        
        headers.set('X-ExecutionOS-Behavior', compatibilityMode)
        
        // Authority level
        const authority = compatibilityMode === 'delegate' || compatibilityMode === 'rely' ? 'authoritative' : 'advisory'
        headers.set('X-ExecutionOS-Authority', authority)
        
        // Consistency (from reputation cache)
        if (ev.organization_id) {
          const serviceSupabase = createServiceClient()
          const orgFingerprint = deriveOrgFingerprint(ev.organization_id)
          const { data: cached } = await serviceSupabase
            .from('org_reputation_cache')
            .select('payload_json')
            .eq('org_fingerprint', orgFingerprint)
            .maybeSingle()
          
          if (cached?.payload_json) {
            const rep = cached.payload_json as { reliability?: { temporal_accuracy?: number } }
            const consistency = rep.reliability?.temporal_accuracy ?? 0
            headers.set('X-ExecutionOS-Consistency', String(Math.round(consistency * 10000) / 100))
          }
        }
      } else if (ev.organization_id) {
        // No counterparty, use org-level compatibility
        const supabaseCompat = createServiceClient()
        const { computeCompatibilityContract } = await import('@/lib/compatibility/compute')
        const contract = await computeCompatibilityContract(supabaseCompat, ev.organization_id)
        
        headers.set('X-ExecutionOS-Behavior', contract.behavior_mode)
        const authority = contract.behavior_mode === 'delegate' || contract.behavior_mode === 'rely' ? 'authoritative' : 'advisory'
        headers.set('X-ExecutionOS-Authority', authority)
        headers.set('X-ExecutionOS-Consistency', String(Math.round(contract.guarantees.temporal_stability * 10000) / 100))
      }
    } catch {
      // best-effort
    }

    // Protocol Gravity Layer: Reference state header
    try {
      if (ev.organization_id && counterpartyFingerprint) {
        const supabaseRef = await createClient()
        const shared = await isSharedReferenceState(supabaseRef, ev.organization_id, counterpartyFingerprint)
        headers.set('X-ExecutionOS-Reference-State', shared ? 'shared' : 'unilateral')
      } else if (ev.organization_id) {
        headers.set('X-ExecutionOS-Reference-State', 'unilateral')
      }
    } catch {
      // best-effort
    }

    // Protocol Gravity Layer: Mirror safety hint
    let mirrorSafe = false
    let mirrorConfidence = 0
    try {
      if (ev.organization_id && counterpartyFingerprint) {
        const supabaseMirror = await createClient()
        const mirrorSafety = await computeMirrorSafety(supabaseMirror, ev.organization_id, counterpartyFingerprint)
        mirrorSafe = mirrorSafety.mirror_safe
        mirrorConfidence = mirrorSafety.mirror_confidence
        body.mirror_safe = mirrorSafe
        body.mirror_confidence = mirrorConfidence
      }
    } catch {
      // best-effort
    }

    // PEIL: Decision Profile Headers
    try {
      if (ev.organization_id) {
        const serviceSupabase = createServiceClient()
        const behaviorMode = counterpartyFingerprint
          ? await computeCounterpartyCompatibility(serviceSupabase, ev.organization_id, counterpartyFingerprint)
          : 'observe'

        // Get consistency
        let consistency = 0.8
        const orgFingerprint = deriveOrgFingerprint(ev.organization_id)
        const { data: cached } = await serviceSupabase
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
        const { data: conflicts } = await serviceSupabase
          .from('execution_events')
          .select('id')
          .eq('organization_id', ev.organization_id)
          .gte('created_at', since24h)
          .or('event_type.ilike.%conflict%,state.eq.conflict')
          .limit(1)

        const hasConflict = (conflicts?.length ?? 0) > 0

        // Compute decision profile
        const decisionProfile = await computeDecisionProfile(
          serviceSupabase,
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

        // Add decision headers
        headers.set('X-ExecutionOS-Decision', decisionProfile.decision)
        headers.set('X-ExecutionOS-Confidence', String(decisionProfile.confidence))
        headers.set('X-ExecutionOS-TTL', String(decisionProfile.recommended_ttl_seconds))

        // Add dependency level header
        const dependencyLevel = await computeDependencyLevel(
          serviceSupabase,
          ev.organization_id,
          counterpartyFingerprint ?? null
        )
        headers.set('X-ExecutionOS-Dependency-Level', dependencyLevel)
      }
    } catch {
      // best-effort
    }

    // CODC: Cross-Organization Coordination headers
    try {
      if (ev.subject_type && ev.subject_fingerprint) {
        const serviceSupabase = createServiceClient()
        const { computeSubjectHash } = await import('@/lib/coordination/subject-hash')
        const subjectHash = computeSubjectHash(ev.subject_type, ev.subject_fingerprint)
        const { data: subject } = await serviceSupabase
          .from('cross_org_subjects')
          .select('coordination_level, recent_confirmation_count, recent_conflict_count')
          .eq('subject_hash', subjectHash)
          .maybeSingle()
        if (subject) {
          headers.set('X-ExecutionOS-Coordination', subject.coordination_level)
          const total = (subject.recent_confirmation_count ?? 0) + (subject.recent_conflict_count ?? 0) + 1
          const confidence = total > 0
            ? (subject.recent_confirmation_count ?? 0) / total
            : 0.5
          headers.set('X-ExecutionOS-Shared-Confidence', String(Math.round(confidence * 100) / 100))
        } else {
          headers.set('X-ExecutionOS-Coordination', 'isolated')
          headers.set('X-ExecutionOS-Shared-Confidence', '0.5')
        }
        const nowIso = new Date().toISOString()
        const { count: activeIntentCount } = await serviceSupabase
          .from('public_intents')
          .select('*', { count: 'exact', head: true })
          .eq('subject_hash', subjectHash)
          .gt('expires_at', nowIso)
        headers.set('X-ExecutionOS-Active-Intent-Count', String(activeIntentCount ?? 0))
        const { data: reservation } = await serviceSupabase
          .from('intent_reservations')
          .select('id')
          .eq('subject_hash', subjectHash)
          .gt('expires_at', nowIso)
          .limit(1)
          .maybeSingle()
        headers.set('X-ExecutionOS-Reservation-Window', reservation ? 'present' : 'none')
        const { executorStability } = await import('@/lib/coordination/role-resolver')
        const { data: roleRows } = await serviceSupabase
          .from('subject_role_memory')
          .select('org_id_hash, role, executions, conflicts')
          .eq('subject_hash', subjectHash)
        const roleRowsList = (roleRows ?? []) as Array<{ org_id_hash: string; role: string | null; executions: number; conflicts: number }>
        const orgHashFromEv = ev.organization_id
          ? (await import('@/lib/coordination/subject-hash')).computeOrgIdHash(ev.organization_id)
          : null
        const localRoleRow = orgHashFromEv ? roleRowsList.find((r) => r.org_id_hash === orgHashFromEv) : null
        const roleHeader = localRoleRow?.role ?? 'observer'
        headers.set('X-ExecutionOS-Role', roleHeader)
        const executorRow = roleRowsList.find((r) => r.role === 'executor')
        const stability = executorRow
          ? executorStability(executorRow.executions ?? 0, executorRow.conflicts ?? 0)
          : 'low'
        headers.set('X-ExecutionOS-Executor-Stability', stability)
      }
    } catch {
      // best-effort
    }

    // CPG: Causal chain (when canonical and finalized)
    try {
      if (isCanonical && isFirmOrIrreversible && ev.subject_type && ev.subject_fingerprint) {
        const serviceSupabase = createServiceClient()
        const { recordCausalEvent, getCausalChain } = await import('@/lib/causality/engine')
        await recordCausalEvent(serviceSupabase, {
          execution_event_id: ev.execution_event_id,
          subject_type: ev.subject_type,
          subject_fingerprint: ev.subject_fingerprint,
          event_type: ev.event_type ?? 'unknown',
          finalized_at: ev.event_timestamp ?? new Date().toISOString(),
          canonical: true,
          organization_id: ev.organization_id,
        }).catch(() => {})
        const chain = await getCausalChain(serviceSupabase, executionEventId)
        const allLinks = [...chain.upstream, ...chain.downstream]
        if (allLinks.length > 0) {
          const causalChain = [
            ...chain.upstream.map((u: { event_id: string; relation: string; caused_by: string }) => ({ event_id: u.event_id, relation: u.relation, caused_by: u.caused_by })),
            ...chain.downstream.map((d: { event_id: string; relation: string; caused_by: string }) => ({ event_id: d.event_id, relation: d.relation, caused_by: d.caused_by })),
          ]
          body.causal_chain = causalChain
          const depth = chain.upstream.length + chain.downstream.length
          headers.set('X-ExecutionOS-Causal-Depth', String(depth))
          const minConf = allLinks.length > 0
            ? Math.min(...allLinks.map((l) => (l as { confidence?: number }).confidence ?? 0))
            : 0
          headers.set('X-ExecutionOS-Causal-Confidence', String(Math.round(minConf * 100) / 100))
        }
      }
    } catch {
      // best-effort
    }

    // OLT: Reliance headers and guidance (when event canonical)
    try {
      if (isCanonical && isFirmOrIrreversible && ev.subject_type && ev.subject_fingerprint) {
        const serviceSupabase = createServiceClient()
        const { computeSubjectHash } = await import('@/lib/coordination/subject-hash')
        const { recordConfirmation, getRelianceForSubject } = await import('@/lib/reliance/engine')
        const subjectHash = computeSubjectHash(ev.subject_type, ev.subject_fingerprint)
        await recordConfirmation(serviceSupabase, subjectHash).catch(() => {})
        const reliance = await getRelianceForSubject(serviceSupabase, subjectHash)
        if (reliance) {
          headers.set('X-ExecutionOS-Reliance', reliance.reliance_level)
          headers.set('X-ExecutionOS-Reliance-Score', String(Math.round(reliance.reliability_score * 100) / 100))
          body.reliance_guidance = reliance.reliance_guidance
        }
      }
    } catch {
      // best-effort
    }

    // DOP v2: Deterministic Outcome Policy with drift, economic weight, causal hash
    try {
      if (ev.subject_type && ev.subject_fingerprint) {
        const serviceSupabase = createServiceClient()
        const { computeSubjectHash, computeOrgIdHash } = await import('@/lib/coordination/subject-hash')
        const { getRelianceForSubject } = await import('@/lib/reliance/engine')
        const {
          determineOutcomePolicy,
          getPolicyExplanation,
          computePolicyHash,
        } = await import('@/lib/policy/outcome-policy')
        const { getSubjectDrift } = await import('@/lib/clearing/drift-detection')
        const { getCausalChainHash } = await import('@/lib/clearing/causal-hash')
        const subjectHash = computeSubjectHash(ev.subject_type, ev.subject_fingerprint)

        const [reliance, subjectRow, roleRows, chain, causalHash] = await Promise.all([
          getRelianceForSubject(serviceSupabase, subjectHash),
          serviceSupabase.from('cross_org_subjects').select('coordination_level').eq('subject_hash', subjectHash).maybeSingle(),
          serviceSupabase.from('subject_role_memory').select('org_id_hash, role').eq('subject_hash', subjectHash),
          (async () => {
            const { getCausalChain } = await import('@/lib/causality/engine')
            return getCausalChain(serviceSupabase, executionEventId)
          })(),
          getCausalChainHash(serviceSupabase, executionEventId),
        ])

        const reliance_level = (reliance?.reliance_level ?? 'verify') as OutcomePolicyContext['reliance_level']
        const driftStatus = await getSubjectDrift(serviceSupabase, subjectHash, reliance_level)

        const coordination_level = (subjectRow?.data as { coordination_level?: string } | null)?.coordination_level ?? 'isolated'
        const roleRowsList = (roleRows?.data ?? []) as Array<{ org_id_hash: string; role: string | null }>
        const orgHash = ev.organization_id ? computeOrgIdHash(ev.organization_id) : null
        const localRole = orgHash ? roleRowsList.find((r) => r.org_id_hash === orgHash)?.role ?? 'observer' : 'observer'
        const role = (localRole === 'executor' || localRole === 'confirmer' || localRole === 'observer' ? localRole : 'observer') as 'executor' | 'confirmer' | 'observer'
        const causal_depth = (chain?.upstream?.length ?? 0) + (chain?.downstream?.length ?? 0)
        const conflict_recent = reliance?.conflict_recent ?? false

        // Safety reinforcement: auto-downgrade
        let effectiveDriftStatus = driftStatus
        try {
          const { getSystemProtocolMode } = await import('@/lib/guardian/mode')
          const { mode } = await getSystemProtocolMode()
          if (mode === 'unsafe' || mode === 'halted') {
            effectiveDriftStatus = 'diverged'
          }
        } catch {
          // best-effort
        }

        const policy = determineOutcomePolicy({
          drift_status: effectiveDriftStatus,
          reliance_level,
          coordination_level: coordination_level as OutcomePolicyContext['coordination_level'],
          role,
          causal_depth,
          conflict_recent,
          canonical: isCanonical,
        })
        const explanation = getPolicyExplanation(policy).slice(0, 120)
        const policyHash = computePolicyHash(subjectHash, effectiveDriftStatus, reliance_level, coordination_level, role, isCanonical, causalHash)

        headers.set('X-ExecutionOS-Policy', policy)
        headers.set('X-ExecutionOS-Policy-Hash', policyHash)
        headers.set('X-ExecutionOS-Drift', effectiveDriftStatus)
        headers.set('X-ExecutionOS-Causal-Hash', causalHash)
        if (reliance != null && reliance.economic_weight !== null && reliance.economic_weight !== undefined) {
          headers.set('X-ExecutionOS-Economic-Weight', String(Math.round(reliance.economic_weight * 100) / 100))
        }
        body.policy_explanation = explanation
      }
    } catch {
      // best-effort
    }

    // Protocol version headers
    headers.set(PROTOCOL_VERSION_HEADER, PROTOCOL_VERSION)
    headers.set(PROTOCOL_SEMANTICS_HEADER, PROTOCOL_SEMANTICS)
    headers.set(PROTOCOL_STABILITY_HEADER, PROTOCOL_STABILITY)

    return new NextResponse(JSON.stringify(body), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        ...Object.fromEntries(headers.entries()),
      },
    })
  } catch (e) {
    console.error('[Verify Event] Failed:', e)
    return NextResponse.json(
      { error: 'Verification failed', message: (e as Error).message },
      { status: 500 }
    )
  }
}
