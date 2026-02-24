/**
 * ExecutionOS v2 — Public Clearing Endpoint. Canonical clearing API for inter-company operational state.
 * Cacheable; no auth; no org identity; no PII.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { getExecutionEvent } from '@/lib/anchor/event-identity'
import { computeSubjectHash, computeOrgIdHash } from '@/lib/coordination/subject-hash'
import { getRelianceForSubject } from '@/lib/reliance/engine'
import { getCausalChain } from '@/lib/causality/engine'
import { getSubjectDrift } from '@/lib/clearing/drift-detection'
import { getCausalChainHash } from '@/lib/clearing/causal-hash'
import {
  determineOutcomePolicy,
  getPolicyExplanation,
  computePolicyHash,
  type OutcomePolicyContext,
} from '@/lib/policy/outcome-policy'
import { checkPublicRateLimit, getClientIP } from '@/lib/public/rate-limit'

export const dynamic = 'force-dynamic'
export const revalidate = 60

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ executionEventId: string }> }
) {
  try {
    const ip = getClientIP(request)
    const rateLimitCheck = await checkPublicRateLimit('clearing', ip)
    if (!rateLimitCheck.allowed) {
      return NextResponse.json(
        { error: 'Rate limited', error_code: 'RATE_LIMITED' },
        { status: 429, headers: { 'Retry-After': String(rateLimitCheck.retryAfterSeconds ?? 60) } }
      )
    }

    const startMs = Date.now()
    const { executionEventId } = await params
    if (!executionEventId) {
      return NextResponse.json({ error: 'Missing execution_event_id' }, { status: 400 })
    }

    const url = new URL(request.url)
    const sig = url.searchParams.get('sig')
    const ts = url.searchParams.get('ts')
    const { verifyClearingSignature, buildSignedClearingUrl } = await import('@/lib/clearing/signed-reference')
    const verifiedReference = verifyClearingSignature(executionEventId, sig, ts)

    const event = await getExecutionEvent(executionEventId)
    if (!event.exists || !event.event) {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 })
    }

    const ev = event.event as {
      subject_type?: string
      subject_fingerprint?: string
      organization_id?: string
      canonical?: boolean
    }
    if (!ev.subject_type || !ev.subject_fingerprint) {
      const baseUrl = process.env.NEXT_PUBLIC_APP_URL || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'https://executionos.com')
      const clearingReferenceUrl = buildSignedClearingUrl(baseUrl, executionEventId)
      const supabaseMinimal = createServiceClient()
      const { logVerification } = await import('@/lib/ecosystem/verification-log')
      logVerification(supabaseMinimal, executionEventId, ip, request.headers.get('user-agent'))
      const headers: Record<string, string> = {
        'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120',
        'X-ExecutionOS-Clearing-Reference': clearingReferenceUrl,
      }
      if (verifiedReference) headers['X-ExecutionOS-Verified-Reference'] = 'true'
      return NextResponse.json(
        {
          canonical: ev.canonical === true,
          causal_chain: { upstream: [], downstream: [] },
          reliance_level: 'verify',
          policy: 'ignore',
          drift_status: 'aligned',
          policy_hash: '',
          causal_hash: '',
          clearing_reference_url: clearingReferenceUrl,
        },
        { headers }
      )
    }

    const subjectHash = computeSubjectHash(ev.subject_type, ev.subject_fingerprint)
    const supabase = createServiceClient()

    const { logVerification } = await import('@/lib/ecosystem/verification-log')
    logVerification(supabase, executionEventId, ip, request.headers.get('user-agent'))

    const integratorHeader = request.headers.get('X-ExecutionOS-Integrator')
    if (integratorHeader) {
      const { recordIntegrator } = await import('@/lib/ecosystem/subject-integrators')
      await recordIntegrator(supabase, subjectHash, integratorHeader)
    }

    const { getIntegratorCountForSubject } = await import('@/lib/ecosystem/subject-integrators')
    const [reliance, subjectRow, roleRows, chain, causalHash, profile, integratorCount] = await Promise.all([
      getRelianceForSubject(supabase, subjectHash),
      supabase.from('cross_org_subjects').select('coordination_level').eq('subject_hash', subjectHash).maybeSingle(),
      supabase.from('subject_role_memory').select('org_id_hash, role').eq('subject_hash', subjectHash),
      getCausalChain(supabase, executionEventId),
      getCausalChainHash(supabase, executionEventId),
      supabase.from('subject_profiles').select('profile_type').eq('subject_hash', subjectHash).maybeSingle(),
      getIntegratorCountForSubject(supabase, subjectHash),
    ])

    const reliance_level = (reliance?.reliance_level ?? 'verify') as OutcomePolicyContext['reliance_level']
    let driftStatus = await getSubjectDrift(supabase, subjectHash, reliance_level)

    // v2.1: Billing drift override (when billing_profile)
    const profileType = (profile?.data as { profile_type?: string } | null)?.profile_type
    if (profileType === 'billing_profile' && ev.subject_fingerprint) {
      try {
        const { checkBillingDrift } = await import('@/lib/billing/drift-rules')
        const billingDrift = await checkBillingDrift(supabase, ev.subject_fingerprint)
        if (billingDrift) driftStatus = billingDrift
      } catch {
        // best-effort
      }
    }

    // v2.1: Derive billing_status if billing_profile
    let billingStatus: string | null = null
    if (profileType === 'billing_profile' && ev.subject_fingerprint) {
      try {
        const { deriveBillingStatus } = await import('@/lib/billing/billing-status')
        billingStatus = (await deriveBillingStatus(supabase, ev.subject_fingerprint)) ?? null
      } catch {
        // best-effort
      }
    }

    const coordination_level =
      ((subjectRow?.data as { coordination_level?: string } | null)?.coordination_level ?? 'isolated') as OutcomePolicyContext['coordination_level']
    const roleRowsList = (roleRows?.data ?? []) as Array<{ org_id_hash: string; role: string | null }>
    const orgHash = ev.organization_id ? computeOrgIdHash(ev.organization_id) : null
    const localRole = orgHash ? roleRowsList.find((r) => r.org_id_hash === orgHash)?.role ?? 'observer' : 'observer'
    const role = (localRole === 'executor' || localRole === 'confirmer' || localRole === 'observer'
      ? localRole
      : 'observer') as OutcomePolicyContext['role']
    const causal_depth = (chain?.upstream?.length ?? 0) + (chain?.downstream?.length ?? 0)
    const conflict_recent = reliance?.conflict_recent ?? false
    const canonical = ev.canonical === true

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

    let effectiveDriftForPolicy = effectiveDriftStatus
    try {
      const { isParentDiverged } = await import('@/lib/clearing/parent-dependency')
      if (await isParentDiverged(supabase, subjectHash)) {
        effectiveDriftForPolicy = 'diverged'
      }
    } catch {
      // best-effort
    }

    const policy = determineOutcomePolicy({
      drift_status: effectiveDriftForPolicy,
      reliance_level,
      coordination_level,
      role,
      causal_depth,
      conflict_recent,
      canonical,
    })
    const policyHash = computePolicyHash(subjectHash, effectiveDriftForPolicy, reliance_level, coordination_level, role, canonical, causalHash)

    // v2.2: Free tier — if over limit, still verify but restrict advanced signals
    let finalPolicy = policy
    let finalDriftStatus = effectiveDriftStatus
    let includeBillingStatus = !!billingStatus
    if (ev.organization_id) {
      try {
        const { isWithinFreeTier, incrementSubjectsClearedUsage } = await import('@/lib/monetization/usage-limits')
        const { recordCanonicalEvent, recordFirstDriftDetected, recordFirstPolicyProceed, incrementSubjectsCleared } = await import('@/lib/monetization/activation-metrics')
        if (canonical) {
          await recordCanonicalEvent(supabase, ev.organization_id)
          await incrementSubjectsCleared(supabase, ev.organization_id)
          await incrementSubjectsClearedUsage(supabase, ev.organization_id, 1)
          if (policy === 'proceed') await recordFirstPolicyProceed(supabase, ev.organization_id)
          if (effectiveDriftStatus !== 'aligned') await recordFirstDriftDetected(supabase, ev.organization_id)
        }
        const withinLimit = await isWithinFreeTier(supabase, ev.organization_id)
        if (!withinLimit) {
          finalPolicy = 'wait'
          finalDriftStatus = 'aligned'
          includeBillingStatus = false
        }
      } catch {
        // best-effort
      }
    }

    const causalChain = {
      upstream: chain?.upstream ?? [],
      downstream: chain?.downstream ?? [],
    }

    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'https://executionos.com')
    const clearingReferenceUrl = buildSignedClearingUrl(baseUrl, executionEventId)

    if (ev.organization_id) {
      const { maybeSendDriftWebhook, recordCurrentDriftState } = await import('@/lib/ecosystem/drift-webhook')
      if (finalDriftStatus === 'diverged') {
        maybeSendDriftWebhook(supabase, ev.organization_id, subjectHash, finalPolicy).catch(() => {})
      }
      recordCurrentDriftState(supabase, subjectHash, finalDriftStatus).catch(() => {})
    }

    const responseBody: Record<string, unknown> = {
      canonical,
      causal_chain: causalChain,
      reliance_level,
      policy: finalPolicy,
      drift_status: finalDriftStatus,
      policy_hash: policyHash,
      causal_hash: causalHash,
      clearing_reference_url: clearingReferenceUrl,
    }

    if (includeBillingStatus && billingStatus) {
      responseBody.billing_status = billingStatus
    }

    let stabilityScore = 0.5
    let policyStability = 0.5
    let driftRate = 0
    try {
      const { getStabilitySignals } = await import('@/lib/observability/stability-score')
      const driftEvents30d = ev.organization_id
        ? ((await supabase.from('organization_usage').select('drift_events').eq('organization_id', ev.organization_id)).data?.reduce((s, r) => s + (r.drift_events ?? 0), 0) ?? 0)
        : 0
      const signals = getStabilitySignals(reliance_level, causal_depth, finalDriftStatus, finalPolicy, driftEvents30d)
      stabilityScore = signals.stability_score
      policyStability = signals.policy_stability
      driftRate = signals.drift_rate
    } catch {
      // best-effort
    }

    // v2.7 AHA wiring: risk_delta, stability_improved, trust_progress, sequence_status (deterministic, no PII)
    let riskDelta = 0
    let stabilityImproved = false
    let trustProgress: { current_level: string; previous_level?: string; improved?: boolean } | null = null
    let sequenceStatus: { payment: string; subscription: string; access: string } | null = null
    try {
      const {
        getRiskDelta: computeRiskDelta,
        updateSubjectDriftStatus,
        getStabilityImproved: computeStabilityImproved,
        getTrustProgress: computeTrustProgress,
        getSequenceStatus: computeSequenceStatus,
      } = await import('@/lib/clearing/aha-wiring')
      riskDelta = await computeRiskDelta(supabase, subjectHash, finalDriftStatus)
      await updateSubjectDriftStatus(supabase, subjectHash, finalDriftStatus)
      stabilityImproved = await computeStabilityImproved(supabase, subjectHash, stabilityScore)
      trustProgress = await computeTrustProgress(supabase, subjectHash, reliance_level)
      if (includeBillingStatus && billingStatus) {
        sequenceStatus = computeSequenceStatus(billingStatus)
      }
    } catch {
      // best-effort
    }
    if (riskDelta > 0) responseBody.risk_delta = riskDelta
    if (stabilityImproved) responseBody.stability_improved = true
    if (trustProgress != null) responseBody.trust_progress = trustProgress
    if (sequenceStatus != null) responseBody.sequence_status = sequenceStatus

    if (ev.organization_id) {
      const { recordClearingLatency } = await import('@/lib/observability/clearing-latency')
      recordClearingLatency(supabase, ev.organization_id, Date.now() - startMs).catch(() => {})
    }

    const { computeConsensusLevel } = await import('@/lib/clearing/consensus-level')
    const { computeTrustCompression } = await import('@/lib/clearing/trust-compression')
    const consensusLevel = computeConsensusLevel(
      coordination_level,
      integratorCount,
      reliance?.confirmations ?? 0
    )
    const trustCompression = computeTrustCompression(stabilityScore, driftRate)

    const headers: Record<string, string> = {
      'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120',
      'X-ExecutionOS-Clearing-Reference': clearingReferenceUrl,
      'X-ExecutionOS-Stability-Score': String(Math.round(stabilityScore * 100) / 100),
      'X-ExecutionOS-Policy-Stability': String(Math.round(policyStability * 100) / 100),
      'X-ExecutionOS-Drift-Rate': String(Math.round(driftRate * 100) / 100),
      'X-ExecutionOS-Consensus-Level': consensusLevel,
      'X-ExecutionOS-Trust-Compression': String(Math.round(trustCompression * 100) / 100),
      'X-ExecutionOS-Infrastructure-Version': '2.7',
    }
    if (verifiedReference) headers['X-ExecutionOS-Verified-Reference'] = 'true'
    if (riskDelta > 0) headers['X-ExecutionOS-Risk-Delta'] = String(riskDelta)
    if (stabilityImproved) headers['X-ExecutionOS-Stability-Improved'] = 'true'
    if (trustProgress?.current_level) headers['X-ExecutionOS-Trust-Level'] = trustProgress.current_level

    return NextResponse.json(responseBody, { headers })
  } catch (e) {
    return NextResponse.json({ error: 'Clearing unavailable' }, { status: 500 })
  }
}
