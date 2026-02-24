/**
 * PUBLIC VERIFICATION PAGE — Operational Proof Document
 * 
 * This page is evidence infrastructure, not marketing.
 * A person who did not sign up can independently verify operational outcomes.
 */

import { notFound } from 'next/navigation'
import { headers } from 'next/headers'
import { getExecutionEvent } from '@/lib/anchor/event-identity'
import { createClient } from '@/lib/supabase/server'
import {
  describeWhatHappened,
  renderOperationalStatement,
  deriveCounterpartyAction,
  deriveLiabilityExplanation,
  getEventStatus,
  getProofLayers,
  getProofStrengthLadder,
  getOperationalMeaning,
  formatTimestamp,
  type OperationalProofData,
} from '@/lib/verify/render-operational-proof'
import CopyButton from './copy-button'
import CopyClosureBlockButton from './copy-closure-block-button'
import { recordCounterpartyEncounter, deriveCounterpartyFingerprint } from '@/lib/enrollment/encounter-tracking'
import { computeCounterpartyReadiness } from '@/lib/enrollment/readiness-scoring'
import { generateEnrollmentPack } from '@/lib/enrollment/pack-generation'
import { shouldDeliverPack, deliverEnrollmentPack } from '@/lib/enrollment/delivery'
import { getMutualPassiveTrustContext } from '@/lib/mutual-passive/trust-context'
import { getCounterpartyBenefit } from '@/lib/mutual-passive/benefit-engine'
import { getApnForCounterparty } from '@/lib/mutual-passive/benefit-engine'
import { getVerificationSignals, recordVerifiedState } from '@/lib/network/verification-signals'
import { getBehaviorMode } from '@/lib/network/behavior-modes'
import { getHandshakeForVerification } from '@/lib/network/handshakes'
import { predictFinalizationWindow } from '@/lib/network/finalization-predictor'
import { getIntentFulfillmentForEvent } from '@/lib/intent/resolution-engine'
import type { BehaviorMode } from '@/lib/network/behavior-modes'
import { computeOperationalHistory } from '@/lib/reputation/operational-history'
import { computeOperationalReputation, deriveOrgFingerprint } from '@/lib/reputation/compute'
import { computeCounterpartyCompatibility, computeCompatibilityContract } from '@/lib/compatibility/compute'
import { computeCoordinationLevel } from '@/lib/gravity/coordination'
import { computeAttentionLevel } from '@/lib/attention/attention-level'
import { getAttentionPolicy, shouldCollapseExplanation } from '@/lib/attention/attention-policy'

export const dynamic = 'force-dynamic'
export const revalidate = 300 // Cache for 5 minutes

interface PageProps {
  params: Promise<{ executionEventId: string }>
  searchParams: Promise<{ compact?: string }>
}

export default async function VerifyEventPage({ params, searchParams }: PageProps) {
  const { executionEventId } = await params
  const { compact } = await searchParams
  const isCompactExplicit = compact === 'true'
  
  // Get referrer from headers
  const headersList = await headers()
  const referrer = headersList.get('referer') || undefined

  // Get execution event first (needed for tracking)
  const eventResult = await getExecutionEvent(executionEventId)

  if (!eventResult.exists || !eventResult.event) {
    notFound()
  }

  const event = eventResult.event
  const supabase = await createClient()

  // PDL: Record reference observation if different org verified
  try {
    const { recordReferenceObservation } = await import('@/lib/reference/observations')
    if (referrer) {
      const referrerDomain = new URL(referrer).hostname
      const { deriveCounterpartyFingerprint } = await import('@/lib/enrollment/encounter-tracking')
      const observerFingerprint = deriveCounterpartyFingerprint({ referrerDomain })
      
      if (observerFingerprint && event.organization_id) {
        // Get observer org_id from fingerprint (best-effort)
        const { data: observerOrg } = await supabase
          .from('organizations')
          .select('id')
          .limit(1)
          .maybeSingle()
        
        if (observerOrg && observerOrg.id !== event.organization_id) {
          await recordReferenceObservation(supabase, {
            observerOrgId: observerOrg.id,
            sourceOrgId: event.organization_id,
            executionEventId: event.execution_event_id,
            channelType: 'web',
          }).catch(() => {})
        }
      }
    }
  } catch {
    // Best-effort; don't fail verification
  }

  // Fast verify and network signals (Phase 17, 18, 20)
  let fastVerified = false
  let showPassiveAdoptionFooter = false
  let enrollmentPackUrl: string | null = null
  let timingStable = false
  let counterpartyFingerprint: string | undefined
  let enrollmentPackAvailable = false
  let mutualPassiveActive = false
  let benefitSummary: Awaited<ReturnType<typeof getCounterpartyBenefit>> | null = null
  let apnSummary: Awaited<ReturnType<typeof getApnForCounterparty>> | null = null
  let behaviorMode: BehaviorMode = 'verify'
  let handshakeLevel: 'none' | 'observed' | 'recurring' | 'established' = 'none'
  let finalizationPredictable = false
  let expectedFinalizationSeconds = 0
  let preparationWindow = false
  let fulfillsIntent = false
  let intentBlocked = false
  let operationalHistory: Awaited<ReturnType<typeof computeOperationalHistory>> | null = null
  let reputationStatus: 'stable' | 'highly_stable' | 'operational_backbone' | null = null
  let dependencyEstablished = false
  let compatibilityMode: 'observe' | 'assist' | 'rely' | 'delegate' = 'observe'
  let compatibilityConsistency = 0
  let compatibilityAuthority: 'advisory' | 'authoritative' = 'advisory'
  let coordinationLevel: 'none' | 'observing' | 'mirroring' | 'synchronized' = 'none'
  let isCanonical = false
  let isFirmOrIrreversible = false
  let isConflict = false
  try {
    let referrerDomain: string | undefined
    try {
      if (referrer) {
        referrerDomain = new URL(referrer).hostname
      }
    } catch {
      // Invalid referrer URL, skip
    }

    if (referrerDomain) {
      counterpartyFingerprint = deriveCounterpartyFingerprint({
        referrerDomain,
      })
    }

    const eventHash = (event as any).event_hash ?? ''
    const subjectFingerprint = event.subject_fingerprint ?? ''
    const signals = await getVerificationSignals(supabase, {
      organizationId: event.organization_id,
      executionEventId,
      subjectFingerprint,
      eventHash,
      counterpartyFingerprint: counterpartyFingerprint ?? null,
    })
    fastVerified = signals.fastVerified
    showPassiveAdoptionFooter = signals.showPassiveAdoptionFooter
    enrollmentPackUrl = signals.enrollmentPackUrl
    timingStable = signals.timingStable

    if (counterpartyFingerprint) {
      await recordCounterpartyEncounter({
        organizationId: event.organization_id,
        counterpartyFingerprint,
        executionEventId,
        encounterType: 'verification_page',
      })

      behaviorMode = await getBehaviorMode(supabase, event.organization_id, counterpartyFingerprint)
      const handshake = await getHandshakeForVerification(supabase, event.organization_id, counterpartyFingerprint)
      handshakeLevel = handshake.handshakeLevel

      const prediction = await predictFinalizationWindow(
        supabase,
        event.organization_id,
        counterpartyFingerprint,
        event.subject_type ?? 'subscription'
      )
      if (prediction.predictable) {
        finalizationPredictable = true
        expectedFinalizationSeconds = prediction.expectedSeconds
        if (prediction.expectedSeconds < 600) preparationWindow = true
      }

      // Check mutual passive trust context
      const trustCtx = await getMutualPassiveTrustContext(
        supabase,
        event.organization_id,
        counterpartyFingerprint
      )
      mutualPassiveActive = trustCtx.isActive

      // Compute operational history
      operationalHistory = await computeOperationalHistory(
        supabase,
        event.organization_id,
        counterpartyFingerprint
      )

      // Get reputation status
      try {
        const orgFingerprint = deriveOrgFingerprint(event.organization_id)
        const { createServiceClient } = await import('@/lib/supabase/service')
        const serviceSupabase = createServiceClient()
        const { data: cached } = await serviceSupabase
          .from('org_reputation_cache')
          .select('payload_json')
          .eq('org_fingerprint', orgFingerprint)
          .maybeSingle()
        if (cached?.payload_json) {
          const rep = cached.payload_json as { derived_status?: string }
          reputationStatus = rep.derived_status as 'stable' | 'highly_stable' | 'operational_backbone' | null
        }
      } catch {
        // best-effort
      }

      // Dependency recognition: >25 finalized events in 7 days
      const since7d = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()
      const { count } = await supabase
        .from('execution_events')
        .select('id', { count: 'exact', head: true })
        .eq('organization_id', event.organization_id)
        .in('finality_level', ['firm', 'irreversible'])
        .gte('created_at', since7d)
      dependencyEstablished = (count ?? 0) > 25

      // Compute compatibility mode
      compatibilityMode = await computeCounterpartyCompatibility(
        supabase,
        event.organization_id,
        counterpartyFingerprint
      )

      // Get consistency and authority
      const contract = await computeCompatibilityContract(supabase, event.organization_id)
      compatibilityConsistency = Math.round(contract.guarantees.temporal_stability * 10000) / 100
      compatibilityAuthority = compatibilityMode === 'delegate' || compatibilityMode === 'rely' ? 'authoritative' : 'advisory'

      // Compute coordination level
      coordinationLevel = await computeCoordinationLevel(
        supabase,
        event.organization_id,
        counterpartyFingerprint
      )

      // Compute benefit summary (RMB Layer) and APN
      // Only if event is canonical, finality >= firm, and not conflict
      const isCanonical = (event as { canonical?: boolean }).canonical === true
      const finalityLevel = event.finality_level as string
      const isFirmOrIrreversible = finalityLevel === 'firm' || finalityLevel === 'irreversible'
      const isConflict = event.event_type?.includes('conflict') || (event as { state?: string }).state === 'conflict'

      if (isCanonical && isFirmOrIrreversible && !isConflict) {
        try {
          benefitSummary = await getCounterpartyBenefit(supabase, {
            orgAId: event.organization_id,
            orgBFingerprint: counterpartyFingerprint,
            windowDays: 30,
            preferRollup: true, // Prefer fast rollup
          })

          // Compute APN (same conditions)
          apnSummary = await getApnForCounterparty(supabase, {
            orgId: event.organization_id,
            counterpartyFingerprint,
            windowDays: 30,
          })
        } catch (error) {
          // Benefit/APN computation is best-effort, don't fail page
          console.error('[RMB/APN] Computation failed:', error)
        }
      }
    }

    // Store event state for APN rendering check (casts for ExecutionEventPayload extension shape)
    isCanonical = (event as { canonical?: boolean }).canonical === true
    const finalityLevel = event.finality_level as string
    isFirmOrIrreversible = finalityLevel === 'firm' || finalityLevel === 'irreversible'
    isConflict = event.event_type?.includes('conflict') || (event as { state?: string }).state === 'conflict'

    // Check readiness and generate pack if ready (only if fingerprint exists)
    if (counterpartyFingerprint) {
      const readiness = await computeCounterpartyReadiness({
        organizationId: event.organization_id,
        counterpartyFingerprint,
      })

      if (readiness.isReady) {
        // Generate pack if not exists
        try {
          await generateEnrollmentPack({
            organizationId: event.organization_id,
            counterpartyFingerprint,
          })
        } catch {
          // Pack may already exist, continue
        }

        // Check if should deliver
        const shouldDeliver = await shouldDeliverPack({
          organizationId: event.organization_id,
          counterpartyFingerprint,
          executionEventId,
        })

        if (shouldDeliver) {
          // Mark pack as available for delivery
          enrollmentPackAvailable = true
        }
      }
    }
  } catch (error) {
    // Encounter tracking is best-effort, don't fail page
    console.error('[Enrollment] Encounter tracking failed:', error)
  }

  try {
    const intentSignals = await getIntentFulfillmentForEvent(supabase, executionEventId)
    fulfillsIntent = intentSignals.fulfillsIntent
    intentBlocked = intentSignals.blocked
  } catch {
    // best-effort
  }

  // Store for fast verify next time (Phase 18)
  try {
    const eventHash = (event as any).event_hash
    const subjectFingerprint = event.subject_fingerprint
    if (eventHash && subjectFingerprint) {
      await recordVerifiedState({
        subjectFingerprint,
        canonicalStateHash: eventHash,
        orgScope: event.organization_id,
      })
    }
  } catch {
    // best-effort
  }

  // Gather additional proof data (cast event for OperationalProofData shape)
  const proofData: OperationalProofData = {
    event: event as OperationalProofData['event'],
  }

  // Get settlement if exists
  if (event.settlement_id) {
    const { data: settlement } = await supabase
      .from('settlement_records')
      .select('id, org_a_id, org_b_id, finality_level, settled_at')
      .eq('id', event.settlement_id)
      .single()

    if (settlement) {
      proofData.settlement = settlement as any
    }
  }

  // Get evidence ledger entry
  const { data: ledgerEntry } = await supabase
    .from('evidence_ledger')
    .select('record_hash, previous_hash, merkle_root, signature')
    .eq('reference_id', executionEventId)
    .eq('organization_id', event.organization_id)
    .limit(1)
    .maybeSingle()

  if (ledgerEntry) {
    proofData.evidenceLedger = ledgerEntry as any
  }

  // Get authoritative state if exists
  if (event.authoritative_state_id) {
    const { data: authState } = await supabase
      .from('authoritative_states')
      .select('state, verified_at')
      .eq('id', event.authoritative_state_id)
      .single()

    if (authState) {
      proofData.authoritativeState = authState as any
    }
  }

  // Get coverage if exists
  const { data: coveredExecution } = await supabase
    .from('covered_executions')
    .select('coverage_id')
    .eq('authoritative_state_id', event.authoritative_state_id || '')
    .limit(1)
    .maybeSingle()

  if (coveredExecution) {
    proofData.coverage = {
      status: 'covered',
    }
  }

  // Compute attention level for explanation adaptation
  let attentionLevel: 'observe' | 'assist' | 'rely' | 'delegate' = 'observe'
  let attentionPolicy: ReturnType<typeof getAttentionPolicy> | null = null
  try {
    attentionLevel = await computeAttentionLevel(supabase, event.organization_id).catch(() => 'observe' as const)
    attentionPolicy = getAttentionPolicy(attentionLevel)
  } catch {
    // Best-effort; default to observe
  }

  // Render proof document
  const status = getEventStatus(proofData)
  const whatHappened = describeWhatHappened(proofData)
  const operationalStatement = renderOperationalStatement(proofData)
  const counterpartyAction = deriveCounterpartyAction(proofData)
  const liabilityExplanation = deriveLiabilityExplanation(proofData)
  const proofLayers = getProofLayers(proofData)
  const proofLadder = getProofStrengthLadder(proofData)
  const operationalMeaning = getOperationalMeaning(proofData)

  // Adapt explanation prominence based on attention level
  const explanationCollapsed = attentionPolicy ? shouldCollapseExplanation(attentionLevel) : false
  const showDetailedExplanation = attentionLevel === 'observe'
  const showSummaryExplanation = attentionLevel === 'assist' || attentionLevel === 'rely'
  const showConfirmationOnly = attentionLevel === 'delegate'

  // Get receipt hash if possible (for receipt compatibility block and closure block)
  let receiptHash: string | undefined
  try {
    if (ledgerEntry) {
      receiptHash = ledgerEntry.record_hash
    }
  } catch {
    // Receipt hash is optional, continue without it
  }

  // Compute closure block (APN v1.1) for copy button
  let closureBlock: string | null = null
  let guardianMode = 'normal'
  try {
    // Check guardian mode
    const { data: guardianState } = await supabase
      .from('system_protocol_state')
      .select('mode')
      .limit(1)
      .maybeSingle()
    guardianMode = (guardianState?.mode as string) || 'normal'

    // Only compute closure block if eligible (canonical + firm+ and guardian not halted)
    if (
      isCanonical &&
      isFirmOrIrreversible &&
      !isConflict &&
      guardianMode !== 'halted'
    ) {
      const { renderClosureBlock } = await import('@/lib/proof-propagation/render-closure-block')
      const apnLine = apnSummary?.apnLine || null
      
      // Build full verify URL (absolute)
      const baseUrl = process.env.NEXT_PUBLIC_APP_URL || process.env.VERCEL_URL || 'https://app.executeos.com'
      const fullVerifyUrl = `${baseUrl}/verify/event/${executionEventId}`
      
      closureBlock = renderClosureBlock({
        statement: operationalStatement,
        actionIndicator: counterpartyAction,
        reliance: (event.reliance_level || 'advisory') as any,
        finality: event.finality_level as any,
        executionEventId,
        verifyUrl: fullVerifyUrl,
        receiptHash: receiptHash || null,
        apnLine,
      })
    }
  } catch (error) {
    // Closure block computation is best-effort, don't fail page
    console.warn('[Verify] Closure block computation failed:', error)
  }

  const effectiveCompact = isCompactExplicit || behaviorMode === 'passive'
  const showDelegatedOnly = behaviorMode === 'delegated'
  const hideRedundantSections = behaviorMode === 'assisted' || behaviorMode === 'passive'
  const showManualVerificationGuidance = behaviorMode === 'verify'

  // Delegated mode: reference block + consequence + acceptance line only
  if (showDelegatedOnly) {
    return (
      <html>
        <head>
          <meta charSet="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <title>Operational Proof: {executionEventId}</title>
        </head>
        <body style={{ fontFamily: 'system-ui, sans-serif', padding: '20px', maxWidth: '800px', margin: '0 auto' }}>
          <div style={{ marginBottom: '16px', padding: '12px', backgroundColor: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: '4px' }}>
            <p style={{ margin: 0, fontSize: '16px', fontWeight: '500', color: '#111827' }}>{operationalStatement}</p>
          </div>
          <div style={{ marginBottom: '16px', padding: '12px', backgroundColor: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: '4px' }}>
            <p style={{ margin: '0 0 6px 0', fontSize: '14px', fontWeight: '600', color: '#1e40af' }}>What you should do</p>
            <p style={{ margin: 0, fontSize: '14px', color: '#1e3a8a' }}>{counterpartyAction}</p>
          </div>
          <div style={{ marginBottom: '16px', padding: '12px', backgroundColor: '#fef3c7', border: '1px solid #fde68a', borderRadius: '4px' }}>
            <p style={{ margin: '0 0 6px 0', fontSize: '14px', fontWeight: '600', color: '#92400e' }}>Responsibility</p>
            <p style={{ margin: 0, fontSize: '14px', color: '#78350f' }}>{liabilityExplanation}</p>
          </div>
          <div style={{ marginBottom: '16px', padding: '12px', backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '4px' }}>
            <p style={{ margin: 0, fontSize: '14px', color: '#166534' }}>This outcome is operationally accepted between systems.</p>
          </div>
          {fulfillsIntent && (
            <div style={{ marginBottom: '16px', padding: '12px', backgroundColor: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: '4px', fontSize: '14px', color: '#374151' }}>
              This outcome completed a previously declared operation.
            </div>
          )}
          {intentBlocked && (
            <div style={{ marginBottom: '16px', padding: '12px', backgroundColor: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: '4px', fontSize: '14px', color: '#374151' }}>
              This declared operation cannot complete under current conditions.
            </div>
          )}
          {finalizationPredictable && (
            <div style={{ marginBottom: '16px', padding: '12px', backgroundColor: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: '4px', fontSize: '14px', color: '#374151' }}>
              This type of outcome usually finalizes within ~{expectedFinalizationSeconds} seconds.
            </div>
          )}
          {preparationWindow && (
            <div style={{ marginBottom: '16px', padding: '12px', backgroundColor: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: '4px', fontSize: '14px', color: '#374151' }}>
              Systems may safely prepare changes before final confirmation.
            </div>
          )}
          <div style={{ padding: '15px', backgroundColor: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: '4px', fontFamily: 'monospace', fontSize: '12px', lineHeight: '1.6' }}>
            <div style={{ marginBottom: '4px' }}><strong>REFERENCE</strong></div>
            <div>Event: {executionEventId}</div>
            <div>State: {event.event_type}</div>
            <div>Finality: {event.finality_level}</div>
            <div>Verify: /verify/event/{executionEventId}</div>
            {receiptHash && <div>Hash: {receiptHash}</div>}
          </div>
        </body>
      </html>
    )
  }

  // Compact mode: minimal HTML
  if (effectiveCompact) {
    return (
      <html>
        <head>
          <meta charSet="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <title>Operational Proof: {executionEventId}</title>
        </head>
        <body style={{ fontFamily: 'system-ui, sans-serif', padding: '20px', maxWidth: '800px', margin: '0 auto' }}>
          <div style={{ marginBottom: '20px', padding: '15px', backgroundColor: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: '4px' }}>
            <p style={{ margin: 0, fontSize: '16px', fontWeight: '500', color: '#111827' }}>
              {operationalStatement}
            </p>
          </div>

          <div style={{ marginBottom: '20px', padding: '15px', backgroundColor: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: '4px' }}>
            <p style={{ margin: '0 0 8px 0', fontSize: '14px', fontWeight: '600', color: '#1e40af' }}>What you should do</p>
            <p style={{ margin: 0, fontSize: '14px', color: '#1e3a8a' }}>{counterpartyAction}</p>
          </div>

          <div style={{ marginBottom: '20px', padding: '15px', backgroundColor: '#fef3c7', border: '1px solid #fde68a', borderRadius: '4px' }}>
            <p style={{ margin: '0 0 8px 0', fontSize: '14px', fontWeight: '600', color: '#92400e' }}>Responsibility</p>
            <p style={{ margin: 0, fontSize: '14px', color: '#78350f' }}>{liabilityExplanation}</p>
          </div>

          {fulfillsIntent && (
            <div style={{ marginBottom: '20px', padding: '15px', backgroundColor: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: '4px', fontSize: '14px', color: '#374151' }}>
              This outcome completed a previously declared operation.
            </div>
          )}
          {intentBlocked && (
            <div style={{ marginBottom: '20px', padding: '15px', backgroundColor: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: '4px', fontSize: '14px', color: '#374151' }}>
              This declared operation cannot complete under current conditions.
            </div>
          )}
          {finalizationPredictable && (
            <div style={{ marginBottom: '20px', padding: '15px', backgroundColor: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: '4px', fontSize: '14px', color: '#374151' }}>
              This type of outcome usually finalizes within ~{expectedFinalizationSeconds} seconds.
            </div>
          )}
          {preparationWindow && (
            <div style={{ marginBottom: '20px', padding: '15px', backgroundColor: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: '4px', fontSize: '14px', color: '#374151' }}>
              Systems may safely prepare changes before final confirmation.
            </div>
          )}

          <div style={{ padding: '15px', backgroundColor: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: '4px', fontFamily: 'monospace', fontSize: '12px', lineHeight: '1.6' }}>
            <div style={{ marginBottom: '4px' }}><strong>REFERENCE</strong></div>
            <div>Event: {executionEventId}</div>
            <div>State: {event.event_type}</div>
            <div>Finality: {event.finality_level}</div>
              <div>Verify: {`/verify/event/${executionEventId}`}</div>
            {receiptHash && <div>Hash: {receiptHash}</div>}
          </div>
        </body>
      </html>
    )
  }

  return (
    <div className="min-h-screen bg-white">
      {/* Header */}
      <header className="border-b border-gray-200 bg-gray-50">
        <div className="max-w-4xl mx-auto px-6 py-8">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h1 className="text-2xl font-semibold text-gray-900">Operational Proof</h1>
              <p className="text-sm text-gray-600 mt-1">Event ID: {executionEventId}</p>
            </div>
            <div className="text-right">
              <div className="text-sm text-gray-600">{formatTimestamp(event.event_timestamp)}</div>
            </div>
          </div>

          {/* Handshake state (Phase 24) */}
          {handshakeLevel === 'established' && (
            <div className="mt-2 p-2 bg-gray-50 border border-gray-200 rounded text-sm text-gray-700">
              Systems now operate on shared operational agreement.
            </div>
          )}
          {handshakeLevel === 'recurring' && (
            <div className="mt-2 p-2 bg-gray-50 border border-gray-200 rounded text-sm text-gray-700">
              Systems now share recurring operational history.
            </div>
          )}

          {/* Phase 36: Intent fulfillment (neutral, no UI controls) */}
          {fulfillsIntent && (
            <div className="mt-2 p-2 bg-gray-50 border border-gray-200 rounded text-sm text-gray-700">
              This outcome completed a previously declared operation.
            </div>
          )}
          {intentBlocked && (
            <div className="mt-2 p-2 bg-gray-50 border border-gray-200 rounded text-sm text-gray-700">
              This declared operation cannot complete under current conditions.
            </div>
          )}

          {/* Phase 31: Finalization timing (neutral, no branding) */}
          {finalizationPredictable && (
            <div className="mt-2 p-2 bg-gray-50 border border-gray-200 rounded text-sm text-gray-700">
              This type of outcome usually finalizes within ~{expectedFinalizationSeconds} seconds.
            </div>
          )}
          {preparationWindow && (
            <div className="mt-2 p-2 bg-gray-50 border border-gray-200 rounded text-sm text-gray-700">
              Systems may safely prepare changes before final confirmation.
            </div>
          )}

          {/* Fast verify (Phase 18) */}
          {fastVerified && (
            <div className="mt-2 p-2 bg-green-50 border border-green-200 rounded text-sm text-gray-700">
              Previously finalized — instant confirmation.
            </div>
          )}

          {/* Status Indicators */}
          <div className="flex gap-4 mt-4">
            {status.verified && (
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                <span className="text-sm font-medium text-gray-700">Verified</span>
              </div>
            )}
            {status.finalized && (
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
                <span className="text-sm font-medium text-gray-700">Finalized</span>
              </div>
            )}
            {status.irreversible && (
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 bg-purple-500 rounded-full"></div>
                <span className="text-sm font-medium text-gray-700">Irreversible</span>
              </div>
            )}
          </div>

          {/* PHASE 2: Top 3 Visible Elements - Plain Language Statement */}
          <div className="mt-6 p-4 bg-white border border-gray-200 rounded">
            <p className="text-gray-900 text-lg leading-relaxed font-medium">{operationalStatement}</p>
          </div>

          {/* PHASE 2: Top 3 Visible Elements - What You Should Do */}
          <div className="mt-4 p-4 bg-blue-50 border border-blue-200 rounded">
            <p className="text-sm font-semibold text-blue-900 mb-2">What you should do</p>
            <p className="text-blue-800">{counterpartyAction}</p>
          </div>

          {/* PHASE 2: Top 3 Visible Elements - Responsibility */}
          <div className="mt-4 p-4 bg-yellow-50 border border-yellow-200 rounded">
            <p className="text-sm font-semibold text-yellow-900 mb-2">Responsibility</p>
            <p className="text-yellow-800">{liabilityExplanation}</p>
          </div>

          {/* PHASE 2: Compatibility, Coordination, Mirror Safety, Reference State, Reputation - Immediately Below */}
          {counterpartyFingerprint && (
            <div className="mt-6 space-y-3">
              {/* Compatibility Block */}
              <div className="p-3 bg-gray-50 border border-gray-200 rounded text-sm">
                <div className="font-medium text-gray-900 mb-1">Compatibility</div>
                <div className="text-gray-700 space-y-0.5">
                  <div>Behavior: {compatibilityMode}</div>
                  <div>Consistency: {compatibilityConsistency}%</div>
                  <div>Authority: {compatibilityAuthority}</div>
                </div>
              </div>

              {/* Coordination Level */}
              {coordinationLevel !== 'none' && (
                <div className="p-3 bg-gray-50 border border-gray-200 rounded text-sm">
                  <div className="font-medium text-gray-900 mb-1">Coordination</div>
                  <div className="text-gray-700">{coordinationLevel}</div>
                  {(coordinationLevel === 'mirroring' || coordinationLevel === 'synchronized') && (
                    <div className="mt-1 text-gray-600 text-xs">
                      Systems are maintaining consistent operational state automatically.
                    </div>
                  )}
                </div>
              )}

              {/* Mirror Safety */}
              {mutualPassiveActive && (
                <div className="p-3 bg-gray-50 border border-gray-200 rounded text-sm">
                  <div className="font-medium text-gray-900 mb-1">Mirror Safety</div>
                  <div className="text-gray-700">Active</div>
                </div>
              )}

              {/* Reference State */}
              <div className="p-3 bg-gray-50 border border-gray-200 rounded text-sm">
                <div className="font-medium text-gray-900 mb-1">Reference State</div>
                <div className="text-gray-700">
                  {coordinationLevel === 'mirroring' || coordinationLevel === 'synchronized' ? 'Shared' : 'Unilateral'}
                </div>
              </div>

              {/* PHASE 3: Reputation Dominance Display */}
              {reputationStatus === 'operational_backbone' && (
                <div className="p-3 bg-gray-50 border border-gray-200 rounded text-sm">
                  <div className="font-medium text-gray-900 mb-1">Reputation</div>
                  <div className="text-gray-700">
                    This system acts as a primary operational reference for multiple counterparties.
                  </div>
                </div>
              )}

              {/* PHASE 3: Dependency Signal Reinforcement */}
              {dependencyEstablished && (coordinationLevel === 'mirroring' || coordinationLevel === 'synchronized') && (
                <div className="p-3 bg-gray-50 border border-gray-200 rounded text-sm">
                  <div className="text-gray-700">
                    Systems are maintaining consistent operational state automatically.
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Mutual Passive Trust Indicator */}
          {mutualPassiveActive && (
            <div className="mt-4 p-3 border border-gray-200 rounded text-sm text-gray-700">
              <p>
                Recent interactions between these systems have been consistently aligned.
                Independent verification is temporarily unnecessary.
              </p>
            </div>
          )}

          {/* Reciprocal Mirror Benefit (RMB) Indicator */}
          {!effectiveCompact && benefitSummary && benefitSummary.eligibility.show && benefitSummary.copy.line && (
            <div className="mt-4 p-3 border border-gray-200 rounded text-sm text-gray-700">
              <p>{benefitSummary.copy.line}</p>
            </div>
          )}

          {/* Ambient Proof Nudge (APN) Indicator */}
          {!effectiveCompact &&
            apnSummary &&
            apnSummary.apnEligible &&
            apnSummary.apnLine &&
            isCanonical &&
            isFirmOrIrreversible &&
            !isConflict && (
              <div className="mt-4 p-3 border border-gray-200 rounded text-sm text-gray-700">
                <p>{apnSummary.apnLine}</p>
              </div>
            )}

          {/* Copy Closure Block Button */}
          {!effectiveCompact &&
            closureBlock &&
            isCanonical &&
            isFirmOrIrreversible &&
            !isConflict &&
            guardianMode !== 'halted' && (
              <div className="mt-4">
                <CopyClosureBlockButton closureBlock={closureBlock} />
              </div>
            )}

          {/* Enrollment Notice (if ready) */}
          {enrollmentPackAvailable && counterpartyFingerprint && !mutualPassiveActive && (
            <div className="mt-4 p-3 bg-gray-50 border border-gray-200 rounded text-sm text-gray-700">
              <p className="mb-1">
                Your system has processed multiple finalized outcomes from the same source.
              </p>
              <p>
                <a
                  href={`/api/enrollment/pack?fingerprint=${encodeURIComponent(counterpartyFingerprint)}&org=${event.organization_id}`}
                  className="text-gray-900 underline hover:text-gray-700"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  You can automate this interaction.
                </a>
              </p>
            </div>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-4xl mx-auto px-6 py-12">
        {/* What Happened — Adapted by attention level */}
        <section className="mb-12">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">What Happened</h2>
          {showConfirmationOnly ? (
            <div className="prose prose-sm max-w-none">
              <p className="text-gray-700 leading-relaxed font-medium">{operationalStatement}</p>
            </div>
          ) : showSummaryExplanation ? (
            <div className="prose prose-sm max-w-none">
              <p className="text-gray-700 leading-relaxed">{operationalStatement}</p>
            </div>
          ) : explanationCollapsed ? (
            <details className="prose prose-sm max-w-none">
              <summary className="cursor-pointer text-gray-700 font-medium">{operationalStatement}</summary>
              <div className="mt-4">
                <p className="text-gray-700 leading-relaxed">{whatHappened}</p>
                <div className="mt-4 text-sm text-gray-600">
                  <div><strong>Subject:</strong> {event.subject_type}</div>
                  <div><strong>Event Type:</strong> {event.event_type}</div>
                  <div><strong>Finality:</strong> {event.finality_level}</div>
                  {event.reliance_level && (
                    <div><strong>Reliance Level:</strong> {event.reliance_level}</div>
                  )}
                </div>
              </div>
            </details>
          ) : (
            <div className="prose prose-sm max-w-none">
              <p className="text-gray-700 leading-relaxed">{whatHappened}</p>
              <div className="mt-4 text-sm text-gray-600">
                <div><strong>Subject:</strong> {event.subject_type}</div>
                <div><strong>Event Type:</strong> {event.event_type}</div>
                <div><strong>Finality:</strong> {event.finality_level}</div>
                {event.reliance_level && (
                  <div><strong>Reliance Level:</strong> {event.reliance_level}</div>
                )}
              </div>
            </div>
          )}
        </section>

        {/* Proof Strength Ladder — hidden in assisted for shorter output */}
        {!hideRedundantSections && (
        <section className="mb-12">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">Proof Strength</h2>
          <div className="space-y-2">
            {proofLadder.map((rung) => (
              <div
                key={rung.level}
                className={`flex items-center gap-3 p-3 border rounded ${
                  rung.achieved
                    ? 'bg-green-50 border-green-200'
                    : 'bg-gray-50 border-gray-200 opacity-50'
                }`}
              >
                <div
                  className={`w-8 h-8 rounded flex items-center justify-center font-mono text-xs font-semibold ${
                    rung.achieved ? 'bg-green-500 text-white' : 'bg-gray-300 text-gray-600'
                  }`}
                >
                  {rung.level}
                </div>
                <span
                  className={`font-mono text-sm ${
                    rung.achieved ? 'text-gray-900 font-semibold' : 'text-gray-500'
                  }`}
                >
                  {rung.name}
                </span>
              </div>
            ))}
          </div>
        </section>
        )}

        {/* Why This Is Reliable — hidden in assisted */}
        {!hideRedundantSections && (
        <section className="mb-12">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">Why This Is Reliable</h2>
          <div className="space-y-4">
            {proofLayers.map((layer, idx) => (
              <div key={idx} className="border border-gray-200 rounded p-4">
                <div className="flex items-start gap-3">
                  <div
                    className={`w-3 h-3 rounded-full mt-1 ${
                      layer.status === 'verified'
                        ? 'bg-green-500'
                        : layer.status === 'pending'
                          ? 'bg-yellow-500'
                          : 'bg-gray-300'
                    }`}
                  ></div>
                  <div className="flex-1">
                    <h3 className="font-medium text-gray-900 mb-1">{layer.name}</h3>
                    <p className="text-sm text-gray-700">{layer.explanation}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
        )}

        {/* Operational Meaning */}
        <section className="mb-12">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">Operational Meaning</h2>
          <div className="border-l-4 border-purple-500 pl-4 py-2">
            <p className="text-gray-900 leading-relaxed">{operationalMeaning}</p>
          </div>
          {event.reliance_window_expires_at && (
            <div className="mt-4 text-sm text-gray-600">
              <strong>Reliance Window Expires:</strong> {formatTimestamp(event.reliance_window_expires_at)}
            </div>
          )}
          {timingStable && (
            <div className="mt-4 text-sm text-gray-600">
              Timing of this outcome is historically consistent.
            </div>
          )}
        </section>

        {/* For Your System — hidden in assisted */}
        {!hideRedundantSections && (
        <section className="mb-12">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">How systems normally handle this vs with OpenHeab</h2>
          <div className="grid md:grid-cols-2 gap-6">
            <div className="border border-gray-200 rounded p-4">
              <h3 className="font-medium text-gray-900 mb-3">Without OpenHeab</h3>
              <ul className="space-y-2 text-sm text-gray-700">
                <li>• Manual confirmation required</li>
                <li>• Reconciliation delays</li>
                <li>• Dispute handling needed</li>
                <li>• Duplicate workflows</li>
                <li>• Independent verification loops</li>
              </ul>
            </div>
            <div className="border border-gray-200 rounded p-4 bg-gray-50">
              <h3 className="font-medium text-gray-900 mb-3">With OpenHeab</h3>
              <ul className="space-y-2 text-sm text-gray-700">
                <li>• Accept and continue</li>
                <li>• No polling required</li>
                <li>• No dispute investigation</li>
                <li>• Shared reference ID</li>
                <li>• Single source of truth</li>
              </ul>
            </div>
          </div>
        </section>
        )}

        {/* Self-Serve Adoption */}
        <section className="mb-12">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">Self-Serve Adoption</h2>
          <div className="border border-gray-200 rounded p-4 bg-gray-50">
            <p className="text-gray-700 mb-4">
              You don't need integration to rely on this.
            </p>
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Copyable Reference:
              </label>
              <div className="flex items-center gap-2">
                <code className="flex-1 px-3 py-2 bg-white border border-gray-300 rounded text-sm font-mono text-gray-900">
                  openheab://ref/{executionEventId}
                </code>
                <CopyButton text={`openheab://ref/${executionEventId}`} />
              </div>
            </div>
            <p className="text-sm text-gray-600 mb-4">
              Systems can store this reference as proof of completion.
            </p>
            <div className="pt-4 border-t border-gray-200">
              <a
                href="/docs/MIRROR_WORKER_DEPLOYMENT.md"
                className="text-sm text-blue-600 hover:text-blue-800 underline"
              >
                Enable automatic verification for future events →
              </a>
            </div>
          </div>
        </section>

        {/* Operational History Block */}
        {operationalHistory && counterpartyFingerprint && (
          <section className="mb-12">
            <h2 className="text-xl font-semibold text-gray-900 mb-4">Operational history between systems</h2>
            <div className="border border-gray-200 rounded p-4 bg-gray-50">
              <div className="space-y-2 text-sm text-gray-700">
                <div>Interaction count: {operationalHistory.interaction_count}</div>
                <div>Consistency rate: {Math.round(operationalHistory.consistency_rate * 100)}%</div>
                <div>Timing stability: {Math.round(operationalHistory.timing_stability * 100)}%</div>
                <div>Reliance level: {operationalHistory.reliance_level}</div>
                {reputationStatus === 'operational_backbone' && (
                  <div className="mt-3 pt-3 border-t border-gray-300 text-gray-900 font-medium">
                    This system acts as a primary operational reference across multiple organizations.
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {/* Compatibility Proof Block */}
        {counterpartyFingerprint && (
          <section className="mb-12">
            <h2 className="text-xl font-semibold text-gray-900 mb-4">Compatibility</h2>
            <div className="border border-gray-200 rounded p-4 bg-gray-50 font-mono text-sm">
              <div className="select-all space-y-1">
                <div><strong>COMPATIBILITY</strong></div>
                <div>Behavior: {compatibilityMode}</div>
                <div>Consistency: {compatibilityConsistency}%</div>
                <div>Authority: {compatibilityAuthority}</div>
                <div>Valid-For: 120s</div>
              </div>
            </div>
            {(coordinationLevel === 'mirroring' || coordinationLevel === 'synchronized') && (
              <div className="mt-4 text-sm text-gray-700">
                Systems are maintaining consistent operational state automatically.
              </div>
            )}
          </section>
        )}

        {/* Receipt Compatibility Block */}
        <section className="mb-12">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">Reference</h2>
          <div className="border border-gray-200 rounded p-4 bg-gray-50 font-mono text-sm">
            <div className="select-all space-y-1">
              <div><strong>REFERENCE</strong></div>
              <div>Event: {executionEventId}</div>
              <div>State: {event.event_type}</div>
              <div>Finality: {event.finality_level}</div>
              <div>Verify: /verify/event/{executionEventId}</div>
              {receiptHash && <div>Hash: {receiptHash}</div>}
            </div>
          </div>
        </section>

        {/* Independent Verification — only in verify mode (no manual guidance in assisted/passive) */}
        {showManualVerificationGuidance && (
        <section className="mb-12">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">Independent Verification</h2>
          <div className="border border-gray-200 rounded p-4">
            <p className="text-gray-700 mb-4">
              This file allows offline verification that the record existed at the time issued.
            </p>
            <div className="flex gap-4">
              <a
                href={`/api/verify/event/${executionEventId}/proof.json`}
                download
                className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded hover:bg-gray-50"
              >
                Download JSON Proof
              </a>
              {event.signed_payload && (
                <a
                  href={`/api/verify/event/${executionEventId}/signed`}
                  download
                  className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded hover:bg-gray-50"
                >
                  Download Signed Payload
                </a>
              )}
            </div>
          </div>
        </section>
        )}
      </main>

      {/* Passive adoption footer (Phase 17): only when strength >= active and >5 irreversible in 14d */}
      {showPassiveAdoptionFooter && enrollmentPackUrl && (
        <div className="max-w-4xl mx-auto px-6 py-4 border-t border-gray-200 text-sm text-gray-600">
          <p className="mb-2">
            This system is repeatedly receiving finalized operational outcomes from the same source.
            Continuing manual verification is operationally inefficient.
          </p>
          <a href={enrollmentPackUrl} className="text-gray-700 underline">
            Public enrollment pack
          </a>
        </div>
      )}

      {/* Dependency Recognition Footer */}
      {dependencyEstablished && (
        <div className="max-w-4xl mx-auto px-6 py-4 border-t border-gray-200 text-sm text-gray-600">
          <p>Your system now regularly receives finalized operational outcomes from this source.</p>
        </div>
      )}

      {/* Footer */}
      <footer className="border-t border-gray-200 mt-12">
        <div className="max-w-4xl mx-auto px-6 py-8 text-sm text-gray-600">
          <p>This is an operational proof document. No authentication required for verification.</p>
        </div>
      </footer>
    </div>
  )
}
