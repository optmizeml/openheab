/**
 * INTER-ORGANIZATION SETTLEMENT LAYER — Automatic settlement engine.
 * When authoritative state is valid, counterparties accept ExecutionOS, and (coverage OR high trust):
 * create settlement_record (settled), compute finality, emit executionos.settlement.finalized, append evidence ledger.
 */

import { createClient } from '@/lib/supabase/server'
import { getTrustTier } from '@/lib/ecosystem/trust-tiers'
import { appendEvidenceLedgerEntry } from '@/lib/rrl/evidence-ledger'
import { enqueueDelivery } from '@/lib/deliveries/queue'
import { incrementProtocolMetric } from '@/lib/invariants/metrics'

export type SettlementEventType = 'cancellation' | 'refund' | 'payment' | 'access_revocation' | 'obligation_fulfilled'
export type FinalityLevel = 'soft' | 'firm' | 'irreversible'

function stateToEventType(state: string, subjectType: string): SettlementEventType {
  if (state === 'revoked') {
    if (subjectType === 'account_status' || subjectType === 'service_access') return 'access_revocation'
    if (subjectType === 'subscription') return 'cancellation'
    return 'access_revocation'
  }
  if (state === 'valid') {
    if (subjectType === 'invoice') return 'payment'
    if (subjectType === 'refund') return 'refund'
    return 'obligation_fulfilled'
  }
  return 'obligation_fulfilled'
}

/**
 * Finality rules: soft = confirmed; firm = verified + accepted by counterparties; irreversible = verified + covered + no disputes.
 * COORDINATION GRAVITY: Native participants get faster finality (network priority).
 */
async function computeFinality(
  supabase: Awaited<ReturnType<typeof createClient>>,
  organizationId: string,
  otherOrgId: string,
  hasCoverage: boolean,
  state: string,
  subjectType?: string,
  subjectFingerprint?: string
): Promise<FinalityLevel> {
  if (state !== 'valid') return 'soft'
  
  // COORDINATION GRAVITY SECTION 4: Network priority - native participants get faster finality
  const { getParticipationClass } = await import('@/lib/gravity/participation')
  const [participationA, participationB] = await Promise.all([
    getParticipationClass(organizationId),
    getParticipationClass(otherOrgId),
  ])
  const isNativePair = participationA === 'native' && participationB === 'native'
  const hasNativeParticipant = participationA === 'native' || participationB === 'native'
  
  // ECL SECTION 3: Settlement delay bias from convergence penalties
  const { getSettlementDelayBias } = await import('@/lib/convergence/penalties')
  const delayBiasHours = await getSettlementDelayBias({
    organizationId,
    externalSystem: undefined,
    workflowName: undefined,
  })
  
  // COORDINATION GRAVITY SECTION 5: Interaction tax - unverified participants get slower finality
  const hasUnverified = participationA === 'unverified' || participationB === 'unverified'
  const hasAdversarial = participationA === 'adversarial' || participationB === 'adversarial'
  
  if (!hasCoverage) {
    try {
      const [tierA, tierB] = await Promise.all([getTrustTier(organizationId), getTrustTier(otherOrgId)])
      if (tierA.trustTier === 'trusted' && tierB.trustTier === 'trusted') {
        // Native pairs can reach firm faster
        if (isNativePair) return 'firm'
        // Unverified/adversarial pairs stay at soft longer
        if (hasUnverified || hasAdversarial) return 'soft'
        return 'firm'
      }
    } catch {
      return 'soft'
    }
    return 'soft'
  }
  
  const { data: openDispute } = await supabase
    .from('dispute_resolution_cases')
    .select('id')
    .or(`organization_id.eq.${organizationId},organization_id.eq.${otherOrgId}`)
    .in('liability_status', ['open', 'escalated'])
    .limit(1)
    .maybeSingle()
  
  if (openDispute) return 'firm'
  
  // Native pairs can reach irreversible faster (network priority)
  if (isNativePair) return 'irreversible'
  
  // Unverified/adversarial pairs require more verification (interaction tax)
  if (hasUnverified || hasAdversarial) {
    // Require additional verification classes for unverified
    return 'firm' // Stay at firm longer, require more verification
  }
  
  // Connected participants can reach irreversible
  if (hasNativeParticipant) return 'irreversible'
  
  return 'irreversible'
}

/**
 * Check if either org has active liability coverage for this subject type.
 */
async function hasCoverageForSubject(
  supabase: Awaited<ReturnType<typeof createClient>>,
  orgAId: string,
  orgBId: string,
  subjectType: string
): Promise<boolean> {
  const coverageType = subjectType === 'invoice' ? 'billing' : subjectType === 'refund' ? 'refund' : 'compliance'
  const { data: cov } = await supabase
    .from('liability_coverages')
    .select('id')
    .or(`organization_id.eq.${orgAId},organization_id.eq.${orgBId}`)
    .eq('coverage_type', coverageType)
    .eq('active', true)
    .or('expires_at.is.null,expires_at.gt.' + new Date().toISOString())
    .limit(1)
    .single()
  return !!cov
}

/**
 * After authoritative state is set and bilateral confirmations exist, create settlements for each confirming link.
 * No approval step; auto-settle when state valid + both accept + (coverage OR trust tier high).
 */
export async function tryCreateSettlementsForState(params: {
  authoritativeStateId: string
  organizationId: string
  subjectType: string
  subjectFingerprint: string
  state: string
  confidence: number
}): Promise<void> {
  const supabase = await createClient()
  const { authoritativeStateId, organizationId, subjectType, subjectFingerprint, state, confidence } = params

  const { data: confirmations } = await supabase
    .from('bilateral_confirmations')
    .select('counterparty_link_id')
    .eq('authoritative_state_id', authoritativeStateId)

  if (!confirmations?.length) return

  const linkIds = (confirmations as any[]).map((c) => c.counterparty_link_id)
  const { data: links } = await supabase
    .from('counterparty_links')
    .select('id, org_a_id, org_b_id')
    .in('id', linkIds)

  const eventType = stateToEventType(state, subjectType)
  const now = new Date().toISOString()

  for (const link of links ?? []) {
    const row = link as any
    const orgAId = row.org_a_id
    const orgBId = row.org_b_id
    const hasCoverage = await hasCoverageForSubject(supabase, orgAId, orgBId, subjectType)
    const trustTierA = await getTrustTier(orgAId).catch(() => null)
    const trustTierB = await getTrustTier(orgBId).catch(() => null)
    const highTrust = trustTierA?.trustTier === 'trusted' || trustTierB?.trustTier === 'trusted'
    if (state !== 'valid' && state !== 'revoked') continue
    if (!hasCoverage && !highTrust && state === 'valid') continue

    const finalityLevel = await computeFinality(supabase, orgAId, orgBId, hasCoverage, state, subjectType, subjectFingerprint)

    const { data: existing } = await supabase
      .from('settlement_records')
      .select('id, finality_level')
      .eq('authoritative_state_id', authoritativeStateId)
      .eq('org_a_id', orgAId)
      .eq('org_b_id', orgBId)
      .single()
    
    if (existing) {
      // INVARIANT A: Finality is monotonic — only allow upgrades
      const existingFinality = (existing as any).finality_level as FinalityLevel
      const finalityOrder: Record<FinalityLevel, number> = { soft: 0, firm: 1, irreversible: 2 }
      if (finalityOrder[existingFinality] >= finalityOrder[finalityLevel]) {
        // Existing finality is same or higher — skip (idempotent)
        continue
      }
      // Attempting upgrade — update existing record (database trigger will enforce monotonicity)
      const { error: updateError } = await supabase
        .from('settlement_records')
        .update({
          finality_level: finalityLevel,
          settled_at: now,
        })
        .eq('id', (existing as any).id)
      
      if (updateError) {
        // Database trigger will reject downgrades; log and continue
        if (updateError.message.includes('invalid_finality_transition')) {
          const { recordOperationalViolation } = await import('@/lib/invariants/violations')
          await recordOperationalViolation({
            organizationId: orgAId,
            violationType: 'finality_downgrade_attempt',
            violationReason: `Attempted to update settlement finality from ${existingFinality} to ${finalityLevel}`,
            subjectType,
            subjectFingerprint,
            conflictBasis: authoritativeStateId,
            escalationLevel: 'gate_mode',
          })
        }
        console.warn('[IOSL] settlement update failed', updateError)
        continue
      }
      // Use existing settlement ID for delivery
      const settlementId = (existing as any).id
      if (settlementId && finalityLevel === 'irreversible') {
        try {
          const { data: execEventRow } = await supabase
            .from('execution_events')
            .select('event_timestamp')
            .eq('settlement_id', settlementId)
            .limit(1)
            .maybeSingle()
          const eventCreatedAt = (execEventRow as any)?.event_timestamp ?? now
          const { recordFinalizationTiming } = await import('@/lib/network/finalization-predictor')
          let fpOrgB: string | null = null
          let fpOrgA: string | null = null
          const { data: encB } = await supabase
            .from('counterparty_encounters')
            .select('counterparty_fingerprint')
            .eq('organization_id', orgAId)
            .order('last_seen_at', { ascending: false })
            .limit(1)
            .maybeSingle()
          if (encB) fpOrgB = (encB as any).counterparty_fingerprint
          if (!fpOrgB) {
            const { createHash } = await import('crypto')
            fpOrgB = `org:${createHash('sha256').update(orgBId).digest('hex').slice(0, 16)}`
          }
          const { data: encA } = await supabase
            .from('counterparty_encounters')
            .select('counterparty_fingerprint')
            .eq('organization_id', orgBId)
            .order('last_seen_at', { ascending: false })
            .limit(1)
            .maybeSingle()
          if (encA) fpOrgA = (encA as any).counterparty_fingerprint
          if (!fpOrgA) {
            const { createHash } = await import('crypto')
            fpOrgA = `org:${createHash('sha256').update(orgAId).digest('hex').slice(0, 16)}`
          }
          await recordFinalizationTiming(supabase, {
            eventCreatedAt,
            irreversibleAt: now,
            subjectType,
            orgId: orgAId,
            counterpartyFingerprint: fpOrgB,
          })
          await recordFinalizationTiming(supabase, {
            eventCreatedAt,
            irreversibleAt: now,
            subjectType,
            orgId: orgBId,
            counterpartyFingerprint: fpOrgA,
          })
        } catch (e) {
          console.warn('[IOSL] Failed to record finalization timing (upgrade)', e)
        }
      }
      if (settlementId) {
        await emitSettlementFinalized({
          settlementId,
          subjectType,
          subjectFingerprint,
          orgAId,
          orgBId,
          eventType,
          finalityLevel,
          authoritativeStateId,
        })
        if (finalityLevel === 'firm' || finalityLevel === 'irreversible') {
          try {
            const { data: evRows } = await supabase
              .from('execution_events')
              .select('execution_event_id, organization_id')
              .eq('settlement_id', settlementId)
            const { resolveIntentsForState } = await import('@/lib/intent/resolution-engine')
            const isContradiction = eventType.includes('conflict') || eventType.includes('dispute')
            
            // ACL: Record coordination outcome for network learning
            if (isContradiction) {
              try {
                const { getActiveIntentsForSubject } = await import('@/lib/coordination/intent-broadcast')
                const { recordCoordinationOutcome } = await import('@/lib/coordination/outcomes')
                const activeIntents = await getActiveIntentsForSubject(subjectType, subjectFingerprint)
                if (activeIntents.length >= 2) {
                  // Record conflict outcome
                  await recordCoordinationOutcome({
                    intentHashA: activeIntents[0].intentHash,
                    intentHashB: activeIntents[1].intentHash,
                    outcomeType: 'conflict_occurred',
                    conflictDetected: true,
                  }).catch(() => {})
                }
              } catch {
                // Best-effort
              }
            }
            for (const ev of evRows ?? []) {
              const r = ev as { execution_event_id: string; organization_id: string }
              await resolveIntentsForState({
                supabase,
                organizationId: r.organization_id,
                subjectType,
                subjectFingerprint,
                currentState: state,
                executionEventId: r.execution_event_id,
                finality: finalityLevel,
                isContradiction,
              })
            }
          } catch (e) {
            console.warn('[IOSL] Intent resolution (upgrade) failed', e)
          }
        }
      }
      continue
    }

    // Get current active protocol version ID
    const { getActiveProtocolVersionId } = await import('@/lib/governance/compatibility')
    const protocolVersionId = await getActiveProtocolVersionId()
    
    // New settlement record
    const { data: settlement, error } = await supabase
      .from('settlement_records')
      .insert({
        subject_type: subjectType,
        subject_fingerprint: subjectFingerprint,
        org_a_id: orgAId,
        org_b_id: orgBId,
        event_type: eventType,
        authoritative_state_id: authoritativeStateId,
        settlement_status: 'settled',
        finality_level: finalityLevel,
        settled_at: now,
        protocol_version_id: protocolVersionId, // SECTION 8: Backward compatibility
      })
      .select('id')
      .single()

    if (error) {
      console.warn('[IOSL] settlement insert failed', error)
      continue
    }

    const settlementId = (settlement as any)?.id
    if (settlementId) {
      try {
        await appendEvidenceLedgerEntry({
          organizationId: orgAId,
          recordType: 'settlement',
          referenceId: settlementId,
          payload: { subject_type: subjectType, subject_fingerprint: subjectFingerprint, event_type: eventType, finality_level: finalityLevel, org_a_id: orgAId, org_b_id: orgBId },
        })
      } catch (e) {
        console.warn('[IOSL] evidence ledger settlement append failed', e)
      }

      await emitSettlementFinalized({
        settlementId,
        subjectType,
        subjectFingerprint,
        orgAId,
        orgBId,
        eventType,
        finalityLevel,
        authoritativeStateId,
      })
      
      // EXPECTATION ENGINE: Track expectation realization
      try {
        const { trackExpectationRealization } = await import('@/lib/expectation/realization')
        const { data: events } = await supabase
          .from('execution_events')
          .select('execution_event_id')
          .eq('settlement_id', settlementId)
          .limit(1)
          .maybeSingle()
        
        await trackExpectationRealization({
          subjectType,
          subjectFingerprint,
          actualState: state,
          realizationEventId: events ? (events as any).execution_event_id : undefined,
          organizationId: orgAId,
        })
      } catch (e) {
        console.warn('[IOSL] Failed to track expectation realization', e)
      }
      
      // INSTITUTIONAL ANCHOR: Create canonical execution event for both organizations
      try {
        const { createExecutionEvent } = await import('@/lib/anchor/event-identity')
        
        // Determine evidence classification based on event type
        const evidenceClassification: 'operational' | 'financial' | 'access_control' | 'compliance' =
          eventType === 'payment' || eventType === 'refund' ? 'financial' :
          eventType === 'access_revocation' ? 'access_control' :
          eventType === 'obligation_fulfilled' ? 'compliance' :
          'operational'
        
        // Create event for orgA
        const eventIdA = await createExecutionEvent({
          organizationId: orgAId,
          subjectType,
          subjectFingerprint,
          eventType: `settlement_${eventType}`,
          finalityLevel,
          confidence,
          evidenceClassification,
          settlementId,
          authoritativeStateId,
          hasCoverage, // For computing reliance level
        })
        
        // Create event for orgB
        const eventIdB = await createExecutionEvent({
          organizationId: orgBId,
          subjectType,
          subjectFingerprint,
          eventType: `settlement_${eventType}`,
          finalityLevel,
          confidence,
          evidenceClassification,
          settlementId,
          authoritativeStateId,
          hasCoverage, // For computing reliance level
        })

        // Phase 34: Intent resolution — new state may satisfy pending intents
        try {
          const { resolveIntentsForState } = await import('@/lib/intent/resolution-engine')
          const isContradiction = eventType.includes('conflict') || eventType.includes('dispute')
          await resolveIntentsForState({
            supabase,
            organizationId: orgAId,
            subjectType,
            subjectFingerprint,
            currentState: state,
            executionEventId: eventIdA,
            finality: finalityLevel,
            isContradiction,
          })
          await resolveIntentsForState({
            supabase,
            organizationId: orgBId,
            subjectType,
            subjectFingerprint,
            currentState: state,
            executionEventId: eventIdB,
            finality: finalityLevel,
            isContradiction,
          })
        } catch (e) {
          console.warn('[IOSL] Intent resolution failed', e)
        }
        
        // Store event IDs in settlement notification payload
        // (will be included in emitSettlementFinalized)
      } catch (e) {
        console.warn('[IOSL] Failed to create execution event', e)
      }
      
      // DERIVED REALITY: Create derived states for all connected systems
      try {
        const { upsertDerivedState } = await import('@/lib/derived-reality/state-engine')
        const { computeAssumedState } = await import('@/lib/assumption/assumption-engine')
        const { computeAuthorityStage } = await import('@/lib/assumption/assumption-engine')
        const { computeOrigin } = await import('@/lib/derived-reality/state-engine')
        
        const assumedState = computeAssumedState(finalityLevel)
        const origin = computeOrigin({
          finalityLevel,
          hasSettlement: true,
          isEnforced: false,
        })
        
        // Map event type to derived state
        const derivedStateMap: Record<string, string> = {
          cancellation: 'subscription_cancelled',
          refund: 'refund_completed',
          payment: 'invoice_paid',
          access_revocation: 'access_revoked',
          obligation_fulfilled: 'ticket_closed',
        }
        const derivedState = derivedStateMap[eventType] as any
        
        if (derivedState) {
          // Get all external systems that have interacted with these organizations
          // Check transaction_intents to find which systems have been active
          const { data: intentsA } = await supabase
            .from('transaction_intents')
            .select('external_system')
            .eq('organization_id', orgAId)
            .not('external_system', 'is', null)
            .limit(100)
          const { data: intentsB } = await supabase
            .from('transaction_intents')
            .select('external_system')
            .eq('organization_id', orgBId)
            .not('external_system', 'is', null)
            .limit(100)
          
          const allSystems = new Set([
            ...(intentsA ?? []).map((i: any) => i.external_system),
            ...(intentsB ?? []).map((i: any) => i.external_system),
          ])
          
          // Also check operational_preferences (system-level, not org-level)
          const { data: prefs } = await supabase
            .from('operational_preferences')
            .select('system_name')
            .limit(100)
          if (prefs) {
            prefs.forEach((p: any) => allSystems.add(p.system_name))
          }
          
          // Create derived state for each system
          for (const systemName of allSystems) {
            const authorityStage = await computeAuthorityStage({
              organizationId: orgAId,
              externalSystem: systemName,
              workflowName: `${systemName}:${eventType}`,
            }).catch(() => 'advisory' as const)
            
            await upsertDerivedState({
              organizationId: orgAId,
              externalSystem: systemName,
              subjectType,
              subjectFingerprint,
              derivedState,
              authoritativeStateId,
              settlementId,
              finalityLevel,
              assumedState,
              authorityStage,
              authoritativeProof: {
                state_id: authoritativeStateId,
                settlement_id: settlementId,
                event_type: eventType,
              },
              confidence: confidence,
              origin,
            }).catch(() => {})
            
            // Also create for orgB
            await upsertDerivedState({
              organizationId: orgBId,
              externalSystem: systemName,
              subjectType,
              subjectFingerprint,
              derivedState,
              authoritativeStateId,
              settlementId,
              finalityLevel,
              assumedState,
              authorityStage,
              authoritativeProof: {
                state_id: authoritativeStateId,
                settlement_id: settlementId,
                event_type: eventType,
              },
              confidence: confidence,
              origin,
            }).catch(() => {})
          }
        }
      } catch (e) {
        console.warn('[IOSL] Failed to create derived states', e)
      }
      
      // PROOF PROPAGATION ENGINE: Trigger publication when settlement finalizes
      if (finalityLevel === 'firm' || finalityLevel === 'irreversible') {
        try {
          const { computePublicationPlan, enqueuePublications } = await import('@/lib/proof-propagation/engine')
          const { buildOperationalState } = await import('@/lib/standard/state-primitive')
          
          // Build operational state for both organizations
          const operationalStateA = await buildOperationalState({
            organizationId: orgAId,
            subjectType,
            subjectFingerprint,
          })
          
          const operationalStateB = await buildOperationalState({
            organizationId: orgBId,
            subjectType,
            subjectFingerprint,
          })
          
          // Get execution event
          const { data: execEvent } = await supabase
            .from('execution_events')
            .select('execution_event_id, finality_level, reliance_level')
            .eq('settlement_id', settlementId)
            .limit(1)
            .maybeSingle()
          
          if (execEvent && operationalStateA) {
            const planA = await computePublicationPlan({
              organizationId: orgAId,
              operationalState: operationalStateA,
              executionEvent: {
                execution_event_id: execEvent.execution_event_id,
                finality_level: execEvent.finality_level,
                reliance_level: execEvent.reliance_level,
              },
            })
            await enqueuePublications(planA)

            // PHASE 3: Default propagation: if no rules matched and (firm+irreversible)+canonical, use org_connections
            if (
              planA.length === 0 &&
              (execEvent.finality_level === 'firm' || execEvent.finality_level === 'irreversible') &&
              operationalStateA.canonical
            ) {
              try {
                const { buildDefaultPublicationPlan } = await import('@/lib/proof-propagation/engine')
                let receiptHash: string | null = null
                try {
                  const { data: ledgerEntry } = await supabase
                    .from('evidence_ledger')
                    .select('record_hash')
                    .eq('organization_id', orgAId)
                    .eq('reference_id', execEvent.execution_event_id)
                    .limit(1)
                    .maybeSingle()
                  if (ledgerEntry) {
                    receiptHash = (ledgerEntry as any).record_hash
                  }
                } catch {
                  // Receipt hash optional
                }
                const defaultPlanA = await buildDefaultPublicationPlan({
                  organizationId: orgAId,
                  executionEventId: execEvent.execution_event_id,
                  operationalState: operationalStateA,
                  executionEvent: {
                    execution_event_id: execEvent.execution_event_id,
                    finality_level: execEvent.finality_level,
                    reliance_level: execEvent.reliance_level,
                  },
                  receiptHash,
                })
                await enqueuePublications(defaultPlanA)
              } catch (e) {
                console.warn('[PPE] Default publication plan failed for org A:', e)
              }
            }
          }
          
          if (execEvent && operationalStateB) {
            const planB = await computePublicationPlan({
              organizationId: orgBId,
              operationalState: operationalStateB,
              executionEvent: {
                execution_event_id: execEvent.execution_event_id,
                finality_level: execEvent.finality_level,
                reliance_level: execEvent.reliance_level,
              },
            })
            await enqueuePublications(planB)

            // PHASE 3: Default propagation: if no rules matched and (firm+irreversible)+canonical, use org_connections
            if (
              planB.length === 0 &&
              (execEvent.finality_level === 'firm' || execEvent.finality_level === 'irreversible') &&
              operationalStateB.canonical
            ) {
              try {
                const { buildDefaultPublicationPlan } = await import('@/lib/proof-propagation/engine')
                let receiptHash: string | null = null
                try {
                  const { data: ledgerEntry } = await supabase
                    .from('evidence_ledger')
                    .select('record_hash')
                    .eq('organization_id', orgBId)
                    .eq('reference_id', execEvent.execution_event_id)
                    .limit(1)
                    .maybeSingle()
                  if (ledgerEntry) {
                    receiptHash = (ledgerEntry as any).record_hash
                  }
                } catch {
                  // Receipt hash optional
                }
                const defaultPlanB = await buildDefaultPublicationPlan({
                  organizationId: orgBId,
                  executionEventId: execEvent.execution_event_id,
                  operationalState: operationalStateB,
                  executionEvent: {
                    execution_event_id: execEvent.execution_event_id,
                    finality_level: execEvent.finality_level,
                    reliance_level: execEvent.reliance_level,
                  },
                  receiptHash,
                })
                await enqueuePublications(defaultPlanB)
              } catch (e) {
                console.warn('[PPE] Default publication plan failed for org B:', e)
              }
            }
          }
        } catch (e) {
          console.warn('[PPE] Failed to trigger proof propagation', e)
        }
      }
      
      // SECTION 7: Track fast path metric when irreversible
      if (finalityLevel === 'irreversible') {
        try {
          const { incrementProtocolMetric } = await import('@/lib/invariants/metrics')
          await incrementProtocolMetric({
            metricName: 'fast_path_irreversible_7d',
            organizationId: orgAId,
          })
          await incrementProtocolMetric({
            metricName: 'fast_path_irreversible_7d',
            organizationId: orgBId,
          })
        } catch (e) {
          console.warn('[IOSL] Failed to track fast path metric', e)
        }
      }

      // Phase 27: Finalization predictor — record timing on irreversible transition
      if (finalityLevel === 'irreversible' && settlementId) {
        try {
          const { data: execEventRow } = await supabase
            .from('execution_events')
            .select('event_timestamp')
            .eq('settlement_id', settlementId)
            .limit(1)
            .maybeSingle()
          const eventCreatedAt = (execEventRow as any)?.event_timestamp ?? now
          const { recordFinalizationTiming } = await import('@/lib/network/finalization-predictor')
          let fpOrgB: string | null = null
          let fpOrgA: string | null = null
          const { data: encB } = await supabase
            .from('counterparty_encounters')
            .select('counterparty_fingerprint')
            .eq('organization_id', orgAId)
            .order('last_seen_at', { ascending: false })
            .limit(1)
            .maybeSingle()
          if (encB) fpOrgB = (encB as any).counterparty_fingerprint
          if (!fpOrgB) {
            const { createHash } = await import('crypto')
            fpOrgB = `org:${createHash('sha256').update(orgBId).digest('hex').slice(0, 16)}`
          }
          const { data: encA } = await supabase
            .from('counterparty_encounters')
            .select('counterparty_fingerprint')
            .eq('organization_id', orgBId)
            .order('last_seen_at', { ascending: false })
            .limit(1)
            .maybeSingle()
          if (encA) fpOrgA = (encA as any).counterparty_fingerprint
          if (!fpOrgA) {
            const { createHash } = await import('crypto')
            fpOrgA = `org:${createHash('sha256').update(orgAId).digest('hex').slice(0, 16)}`
          }
          await recordFinalizationTiming(supabase, {
            eventCreatedAt,
            irreversibleAt: now,
            subjectType,
            orgId: orgAId,
            counterpartyFingerprint: fpOrgB,
          })
          await recordFinalizationTiming(supabase, {
            eventCreatedAt,
            irreversibleAt: now,
            subjectType,
            orgId: orgBId,
            counterpartyFingerprint: fpOrgA,
          })
        } catch (e) {
          console.warn('[IOSL] Failed to record finalization timing', e)
        }
      }

      // MUTUAL PASSIVE NEGOTIATION LAYER: Record shared irreversible settlement
      // Only for canonical settlements (check via execution events)
      if (finalityLevel === 'irreversible' && settlementId) {
        try {
          // Check if settlement is canonical (via execution events)
          const { data: execEvents } = await supabase
            .from('execution_events')
            .select('canonical, execution_event_id')
            .eq('settlement_id', settlementId)
            .limit(1)
            .maybeSingle()

          const isCanonical = execEvents?.canonical === true
          const executionEventId = execEvents?.execution_event_id as string | undefined

          // Record feed event for finalized settlement
          if (isCanonical && executionEventId) {
            try {
              const { recordFeedEvent } = await import('@/lib/execution/feed-writer')
              await recordFeedEvent(supabase, {
                organizationId: orgAId,
                sourceType: 'settlement',
                status: 'executed',
                humanSummary: 'Outcome finalized — proof published.',
                executionEventId,
                subjectType,
                subjectFingerprint,
              }).catch(() => {})
              // Also record for orgB if different
              if (orgBId && orgBId !== orgAId) {
                await recordFeedEvent(supabase, {
                  organizationId: orgBId,
                  sourceType: 'settlement',
                  status: 'executed',
                  humanSummary: 'Outcome finalized — proof published.',
                  executionEventId,
                  subjectType,
                  subjectFingerprint,
                }).catch(() => {})
              }
            } catch (e) {
              console.warn('[IOSL] Failed to record settlement_finalized feed event', e)
            }
          }

          if (!isCanonical) {
            // Skip non-canonical settlements for MPNL
            // (MPNL only applies to canonical, irreversible settlements)
          } else {

          const {
            recordSharedIrreversibleSettlement,
            recordConflictResolutionIfApplicable,
            recomputeContradictionRate,
            applyPromotionRules,
          } = await import('@/lib/mutual-passive/relationship-engine')
          const { deriveCounterpartyFingerprint } = await import('@/lib/mutual-passive/fingerprint')

          // Derive counterparty fingerprint for orgB (from orgA's perspective)
          // Try to get from organization metadata or encounters
          let orgBFingerprint: string | null = null

          // Try to get from most recent encounter
          const { data: recentEncounter } = await supabase
            .from('counterparty_encounters')
            .select('counterparty_fingerprint')
            .eq('organization_id', orgAId)
            .order('last_seen_at', { ascending: false })
            .limit(1)
            .maybeSingle()

          if (recentEncounter) {
            orgBFingerprint = recentEncounter.counterparty_fingerprint
          } else {
            // Fallback: create fingerprint from org_b_id hash (privacy-safe)
            const { createHash } = await import('crypto')
            const hash = createHash('sha256').update(orgBId).digest('hex').slice(0, 16)
            orgBFingerprint = `org:${hash}`
          }

          if (orgBFingerprint) {
            // Record shared irreversible settlement
            await recordSharedIrreversibleSettlement(supabase, {
              orgAId,
              orgBFingerprint,
              settlementId,
              occurredAt: now,
            })

            // Record conflict resolution if applicable
            await recordConflictResolutionIfApplicable(supabase, {
              orgAId,
              orgBFingerprint,
              settlementId,
            })

            // Recompute contradiction rate
            await recomputeContradictionRate(supabase, {
              orgAId,
              orgBFingerprint,
            })

            // Apply promotion rules
            await applyPromotionRules(supabase, {
              orgAId,
              orgBFingerprint,
            })

            // Also record from orgB's perspective (symmetric)
            let orgAFingerprint: string | null = null
            const { data: orgAEncounter } = await supabase
              .from('counterparty_encounters')
              .select('counterparty_fingerprint')
              .eq('organization_id', orgBId)
              .order('last_seen_at', { ascending: false })
              .limit(1)
              .maybeSingle()

            if (orgAEncounter) {
              orgAFingerprint = orgAEncounter.counterparty_fingerprint
            } else {
              const { createHash } = await import('crypto')
              const hash = createHash('sha256').update(orgAId).digest('hex').slice(0, 16)
              orgAFingerprint = `org:${hash}`
            }

            if (orgAFingerprint) {
              await recordSharedIrreversibleSettlement(supabase, {
                orgAId: orgBId,
                orgBFingerprint: orgAFingerprint,
                settlementId,
                occurredAt: now,
              })

              await recordConflictResolutionIfApplicable(supabase, {
                orgAId: orgBId,
                orgBFingerprint: orgAFingerprint,
                settlementId,
              })

              await recomputeContradictionRate(supabase, {
                orgAId: orgBId,
                orgBFingerprint: orgAFingerprint,
              })

              await applyPromotionRules(supabase, {
                orgAId: orgBId,
                orgBFingerprint: orgAFingerprint,
              })
            }
          }
          }
        } catch (e) {
          console.warn('[MPNL] Failed to record relationship update', e)
          // Best-effort, don't fail settlement
        }
      }
    }
  }
}

/**
 * Emit executionos.settlement.finalized to both parties via delivery queue.
 */
async function emitSettlementFinalized(params: {
  settlementId: string
  subjectType: string
  subjectFingerprint: string
  orgAId: string
  orgBId: string
  eventType: string
  finalityLevel: string
  authoritativeStateId: string
}): Promise<void> {
  const supabase = await createClient()
  // SECTION 1: Assumed state - true when irreversible
  const assumedState = params.finalityLevel === 'irreversible'
  
  // Get execution event IDs for this settlement
  const { data: events } = await supabase
    .from('execution_events')
    .select('execution_event_id')
    .eq('settlement_id', params.settlementId)
    .limit(2)
  
  const executionEventIds = (events ?? []).map((e: any) => e.execution_event_id)
  
  // Get reliance level from execution events
  let relianceLevel: string | null = null
  if (executionEventIds.length > 0) {
    const { data: event } = await supabase
      .from('execution_events')
      .select('reliance_level, reliance_window_expires_at')
      .eq('execution_event_id', executionEventIds[0])
      .single()
    if (event) {
      relianceLevel = (event as any).reliance_level
    }
  }
  
  const payload = {
    type: 'executionos.settlement.finalized',
    subject: { type: params.subjectType, fingerprint: params.subjectFingerprint },
    event_type: params.eventType,
    finality_level: params.finalityLevel,
    assumed_state: assumedState, // SECTION 1: Assumable outcomes
    authoritative_proof: { state_id: params.authoritativeStateId, settlement_id: params.settlementId },
    execution_reference: executionEventIds[0] ?? null, // SECTION 3: External reference mode
    execution_event_ids: executionEventIds, // All event IDs for this settlement
    reliance_level: relianceLevel, // RELIANCE MANDATE: Reliance declaration
    occurredAt: new Date().toISOString(),
  }
  
  // SECTION 8: Create assumption liability binding if assumed_state = true
  if (assumedState) {
    try {
      const { createAssumptionLiabilityBinding } = await import('@/lib/assumption/assumption-engine')
      await createAssumptionLiabilityBinding({
        settlementId: params.settlementId,
        authoritativeStateId: params.authoritativeStateId,
        organizationId: params.orgAId,
        subjectType: params.subjectType,
        subjectFingerprint: params.subjectFingerprint,
        assumedState: true,
      })
      await createAssumptionLiabilityBinding({
        settlementId: params.settlementId,
        authoritativeStateId: params.authoritativeStateId,
        organizationId: params.orgBId,
        subjectType: params.subjectType,
        subjectFingerprint: params.subjectFingerprint,
        assumedState: true,
      })
    } catch (e) {
      console.warn('[IOSL] Failed to create assumption liability binding', e)
    }
  }

  const urls: { orgId: string; url: string; secret?: string }[] = []
  const { data: endpoints } = await supabase
    .from('webhook_endpoints')
    .select('url, organization_id')
    .or(`organization_id.eq.${params.orgAId},organization_id.eq.${params.orgBId}`)
    .eq('active', true)
  for (const e of endpoints ?? []) {
    const r = e as any
    if (r.url) urls.push({ orgId: r.organization_id, url: r.url })
  }
  const { data: subs } = await supabase
    .from('webhook_subscriptions')
    .select('webhook_url, secret, organization_id')
    .or(`organization_id.eq.${params.orgAId},organization_id.eq.${params.orgBId}`)
  for (const w of subs ?? []) {
    const r = w as any
    if (r.webhook_url) urls.push({ orgId: r.organization_id, url: r.webhook_url, secret: r.secret })
  }

  const defaultSecret = process.env.WEBHOOK_SECRET ?? process.env.EXECUTIONOS_LEDGER_SIGNING_SECRET
  for (const { url, orgId, secret } of urls) {
    try {
      await enqueueDelivery({
        organizationId: orgId,
        destinationType: 'webhook',
        destinationUrl: url,
        payload,
        idempotencyKey: `settlement:${params.settlementId}:${orgId}:${url}`,
        secret: secret ?? defaultSecret,
      })
    } catch (e) {
      console.warn('[IOSL] enqueue settlement webhook failed', e)
    }
  }
}
