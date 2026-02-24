/**
 * PROOF PROPAGATION ENGINE (PPE) — Core Engine
 * 
 * Automatically posts verification links to external systems when operational outcomes become finalized.
 */

import { createClient } from '@/lib/supabase/server'
import { createHash } from 'crypto'
import { enqueueDelivery } from '@/lib/deliveries/queue'
import type { OperationalState } from '@/lib/standard/state-primitive'
import type { SettlementFinality } from '@/lib/ddl/behavior-headers'
import type { RelianceLevel } from '@/lib/reliance/reliance-engine'
import { validateReceiptArtifactNoPII } from '@/lib/oom/receipt-artifact'
import { recordCounterpartyEncounter, deriveCounterpartyFingerprint } from '@/lib/enrollment/encounter-tracking'
import { incrementProtocolMetric } from '@/lib/invariants/metrics'

/**
 * Validate payload contains no PII (reused from receipt artifact validation).
 */
function validateNoPII(payload: Record<string, unknown>): void {
  // Reuse receipt artifact PII validation logic
  try {
    validateReceiptArtifactNoPII(payload as any)
  } catch (error: any) {
    throw new Error(`PII validation failed: ${error.message}`)
  }
}

export interface PublicationIntent {
  organizationId: string
  systemName: string
  targetType: string
  targetFingerprint: string
  executionEventId: string
  publicationType: 'comment' | 'field_update' | 'attachment' | 'message'
  templateKey: string
  verifyUrl: string
  idempotencyKey: string
  renderedBody: string
  receiptHash?: string // Optional receipt artifact hash for inclusion in publication
  apnLine?: string // APN line (Ambient Proof Nudge) - neutral operational drag avoided statement
  benefitRollupId?: string // Reference to benefit rollup for audit
  closureBlock?: string // Closure block (APN v1.1) - statement + action + references + APN
}

export interface PublicationPlanInput {
  organizationId: string
  operationalState: OperationalState
  executionEvent: {
    execution_event_id: string
    finality_level: SettlementFinality
    reliance_level?: RelianceLevel
  }
}

/**
 * Compute publication plan from operational state and execution event.
 * Matches rules and generates publication intents.
 */
export async function computePublicationPlan(
  input: PublicationPlanInput
): Promise<PublicationIntent[]> {
  const supabase = await createClient()
  const intents: PublicationIntent[] = []

  // Get enabled rules for organization
  const { data: rules } = await supabase
    .from('proof_publication_rules')
    .select('*')
    .eq('organization_id', input.organizationId)
    .eq('enabled', true)

  if (!rules || rules.length === 0) {
    return intents
  }

  // Get proof targets for organization
  const { data: targets } = await supabase
    .from('proof_targets')
    .select('*')
    .eq('organization_id', input.organizationId)
    .eq('enabled', true)

  if (!targets || targets.length === 0) {
    return intents
  }

  const { operationalState, executionEvent } = input
  const verifyUrl = `/verify/event/${executionEvent.execution_event_id}`

  // Match rules against operational state
  for (const rule of rules) {
    // Check subject type match
    const matchSubjectTypes = (rule.match_subject_types as string[]) || []
    if (matchSubjectTypes.length > 0 && !matchSubjectTypes.includes(operationalState.subject.type)) {
      continue
    }

    // Check state match
    const matchStates = (rule.match_states as string[]) || []
    if (matchStates.length > 0 && !matchStates.includes(operationalState.state)) {
      continue
    }

    // Check min finality
    const finalityOrder: Record<SettlementFinality, number> = {
      soft: 0,
      firm: 1,
      irreversible: 2,
    }
    if (finalityOrder[executionEvent.finality_level] < finalityOrder[rule.min_finality as SettlementFinality]) {
      continue
    }

    // Check canonical requirement
    if (rule.require_canonical && !operationalState.canonical) {
      continue
    }

    // Check reliance requirement
    if (rule.require_reliance) {
      const requiredReliance = rule.require_reliance as RelianceLevel
      const relianceOrder: Record<RelianceLevel, number> = {
        advisory: 0,
        safe_to_rely: 1,
        must_rely: 2,
      }
      const currentReliance = (executionEvent.reliance_level || 'advisory') as RelianceLevel
      if (relianceOrder[currentReliance] < relianceOrder[requiredReliance]) {
        continue
      }
    }

    // Get template
    const { data: template } = await supabase
      .from('proof_templates')
      .select('*')
      .eq('template_key', rule.template_key)
      .single()

    if (!template) {
      continue
    }

    // Render template
    const renderedBody = renderTemplate(template.body_md, {
      execution_event_id: executionEvent.execution_event_id,
      verify_url: verifyUrl,
      subject_type: operationalState.subject.type,
      state: operationalState.state,
      finality: executionEvent.finality_level,
      reliance: executionEvent.reliance_level || 'advisory',
    })

    // Find targets for this system
    const systemTargets = targets.filter((t) => t.system_name === rule.system_name)

    for (const target of systemTargets) {
      // Generate idempotency key
      const idempotencyKey = generateIdempotencyKey({
        organizationId: input.organizationId,
        systemName: rule.system_name,
        targetType: target.target_type,
        targetFingerprint: target.target_fingerprint,
        executionEventId: executionEvent.execution_event_id,
        publicationType: rule.publication_type,
        templateKey: rule.template_key,
      })

      // Note: Receipt hash computation requires OutcomeOwnership, which we don't have here.
      // Receipt hash can be computed at publication time in the dispatcher if needed.
      // For now, we'll leave it undefined and let the adapter handle it if the rule includes it.
      const receiptHash: string | undefined = undefined

      // Compute APN line (best-effort, must not fail publication)
      let apnLine: string | undefined
      let benefitRollupId: string | undefined
      try {
        // Derive counterparty fingerprint from target (privacy-safe)
        // For adapters, fingerprint might be derived from adapter account ID or target fingerprint
        const { deriveCounterpartyFingerprint } = await import('@/lib/mutual-passive/fingerprint')
        const { getApnForCounterparty } = await import('@/lib/mutual-passive/benefit-engine')
        const { incrementApnMetric } = await import('@/lib/metrics/apn')

        // Try to derive fingerprint from target fingerprint (may be adapter account ID)
        const counterpartyFingerprint = deriveCounterpartyFingerprint({
          adapterAccountId: target.target_fingerprint, // May be adapter account ID
        })

        if (counterpartyFingerprint) {
          // Check APN eligibility (only if event is canonical and finality >= firm)
          if (operationalState.canonical && (executionEvent.finality_level === 'firm' || executionEvent.finality_level === 'irreversible')) {
            const apn = await getApnForCounterparty(supabase, {
              orgId: input.organizationId,
              counterpartyFingerprint,
              windowDays: 30,
            })

            if (apn && apn.apnEligible && apn.apnLine) {
              apnLine = apn.apnLine
              // Get rollup ID for audit
              const { data: rollup } = await supabase
                .from('counterparty_benefit_rollups')
                .select('id')
                .eq('org_a_id', input.organizationId)
                .eq('org_b_fingerprint', counterpartyFingerprint)
                .eq('window_days', 30)
                .maybeSingle()
              benefitRollupId = rollup?.id

              // Track APN emission
              await incrementApnMetric('apn_emitted', input.organizationId)
            } else if (apn) {
              // Track suppression reason
              const reasonCode = apn.reasonCode || 'unknown'
              if (reasonCode === 'guardian_not_normal') {
                await incrementApnMetric('apn_suppressed_guardian', input.organizationId)
              } else if (reasonCode === 'conflicts_present') {
                await incrementApnMetric('apn_suppressed_conflict', input.organizationId)
              } else if (reasonCode === 'counterfactual_present') {
                await incrementApnMetric('apn_suppressed_counterfactual', input.organizationId)
              } else if (reasonCode === 'insufficient_signal') {
                await incrementApnMetric('apn_suppressed_threshold', input.organizationId)
              }
            }
          } else {
            // Event not canonical or finality too low
            await incrementApnMetric('apn_suppressed_noncanonical', input.organizationId)
          }
        }
      } catch (error) {
        // APN computation is best-effort, don't fail publication
        console.warn('[PPE] APN computation failed:', error)
      }

      // Compute closure block (APN v1.1) - best-effort, must not fail publication
      let closureBlock: string | undefined
      try {
        // Only compute closure block if eligible (canonical + firm+ and guardian normal)
        if (operationalState.canonical && (executionEvent.finality_level === 'firm' || executionEvent.finality_level === 'irreversible')) {
          // Check guardian mode
          const { data: guardianState } = await supabase
            .from('system_protocol_state')
            .select('mode')
            .limit(1)
            .maybeSingle()
          const guardianMode = (guardianState?.mode as string) || 'normal'
          
          if (guardianMode === 'normal') {
            // Get statement and action indicator using render helpers
            const { renderOperationalStatement, deriveCounterpartyAction } = await import('@/lib/verify/render-operational-proof')
            
            // Build operational proof data for rendering
            const proofData = {
              event: {
                subject_type: operationalState.subject.type,
                event_type: operationalState.state,
                finality_level: executionEvent.finality_level,
                reliance_level: executionEvent.reliance_level || 'advisory',
              } as any,
            }
            
            const statement = renderOperationalStatement(proofData)
            const actionIndicator = deriveCounterpartyAction(proofData)
            
            // Try to get receipt hash from evidence ledger
            let receiptHashForClosure: string | null = null
            try {
              const { data: ledgerEntry } = await supabase
                .from('evidence_ledger')
                .select('record_hash')
                .eq('organization_id', input.organizationId)
                .eq('reference_id', executionEvent.execution_event_id)
                .limit(1)
                .maybeSingle()
              
              if (ledgerEntry) {
                receiptHashForClosure = (ledgerEntry as any).record_hash
              }
            } catch {
              // Receipt hash is optional, continue without it
            }
            
            // Build full verify URL (absolute)
            const baseUrl = process.env.NEXT_PUBLIC_APP_URL || process.env.VERCEL_URL || 'https://app.executeos.com'
            const fullVerifyUrl = `${baseUrl}${verifyUrl}`
            
            // Render closure block
            const { renderClosureBlock } = await import('./render-closure-block')
            closureBlock = renderClosureBlock({
              statement,
              actionIndicator,
              reliance: (executionEvent.reliance_level || 'advisory') as RelianceLevel,
              finality: executionEvent.finality_level,
              executionEventId: executionEvent.execution_event_id,
              verifyUrl: fullVerifyUrl,
              receiptHash: receiptHashForClosure,
              apnLine: apnLine || null,
            })
          }
        }
      } catch (error) {
        // Closure block computation is best-effort, don't fail publication
        console.warn('[PPE] Closure block computation failed:', error)
      }

      intents.push({
        organizationId: input.organizationId,
        systemName: rule.system_name,
        targetType: target.target_type,
        targetFingerprint: target.target_fingerprint,
        executionEventId: executionEvent.execution_event_id,
        publicationType: rule.publication_type as any,
        templateKey: rule.template_key,
        verifyUrl,
        idempotencyKey,
        renderedBody,
        receiptHash,
        apnLine,
        benefitRollupId,
        closureBlock,
      })
    }
  }

  return intents
}

/**
 * Build default publication plan from org_connections (implicit propagation).
 * Runs when no explicit rules matched and settlement is irreversible + canonical.
 */
export async function buildDefaultPublicationPlan(params: {
  organizationId: string
  executionEventId: string
  operationalState: OperationalState
  executionEvent: {
    execution_event_id: string
    finality_level: SettlementFinality
    reliance_level?: RelianceLevel
  }
  receiptHash?: string | null
}): Promise<PublicationIntent[]> {
  const supabase = await createClient()
  const intents: PublicationIntent[] = []

  // Check guardian mode and publication policy
  const { data: guardianState } = await supabase
    .from('system_protocol_state')
    .select('mode')
    .limit(1)
    .maybeSingle()
  const guardianMode = (guardianState?.mode as string) || 'normal'
  if (guardianMode !== 'normal' && guardianMode !== 'degraded') {
    return intents
  }

  // Import publication policy
  const { isPublicationAllowed } = await import('./publication-policy')

  // Load active org_connections (jira, zendesk, slack, salesforce, microsoft)
  const { data: connections } = await supabase
    .from('org_connections')
    .select('id, system_name, status, metadata')
    .eq('organization_id', params.organizationId)
    .eq('status', 'active')
    .in('system_name', ['jira', 'zendesk', 'slack', 'salesforce', 'microsoft'])

  if (!connections || connections.length === 0) {
    return intents
  }

  const { operationalState, executionEvent } = params
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || process.env.VERCEL_URL || 'https://app.executeos.com'
  const verifyUrl = `${baseUrl}/verify/event/${executionEvent.execution_event_id}`

  // Build closure block
  const { buildClosureBlock } = await import('@/lib/execution-connectors/closure-block')
  let closureBlock: string | undefined
  try {
    const block = buildClosureBlock({
      executionEventId: executionEvent.execution_event_id,
      state: operationalState.state,
      finality: executionEvent.finality_level as 'soft' | 'firm' | 'irreversible',
      canonical: operationalState.canonical,
      assumed: false,
      reliance: (executionEvent.reliance_level || 'advisory') as 'advisory' | 'safe_to_rely' | 'must_rely',
      authorityStage: 'advisory',
      receiptHash: params.receiptHash ?? null,
      settlementId: null,
      verifyUrl,
    })
    closureBlock = block.compact
  } catch (error) {
    console.warn('[PPE] Default closure block build failed:', error)
    return intents
  }

  // Map system to publication type and target type
  const systemMap: Record<string, { publicationType: 'comment' | 'message'; targetType: string }> = {
    jira: { publicationType: 'comment', targetType: 'issue' },
    zendesk: { publicationType: 'comment', targetType: 'ticket' },
    slack: { publicationType: 'message', targetType: 'channel' },
  }

  // Import default destination resolution
  const { resolveDefaultDestination } = await import('./default-destination')

  for (const conn of connections) {
    const systemName = conn.system_name as string
    const mapping = systemMap[systemName]
    if (!mapping) continue

    // Check publication policy before resolving destination
    const policyCheck = isPublicationAllowed({
      guardianMode: guardianMode as 'normal' | 'degraded' | 'unsafe' | 'halted',
      provider: systemName as 'slack' | 'jira' | 'zendesk',
      publicationType: mapping.publicationType,
      finality: executionEvent.finality_level as 'soft' | 'firm' | 'irreversible',
      canonical: operationalState.canonical,
      reliance: (executionEvent.reliance_level || 'advisory') as 'advisory' | 'safe_to_rely' | 'must_rely',
    })

    if (!policyCheck.allowed) {
      // Record skip with policy reason
      const skipIdempotencyKey = generateIdempotencyKey({
        organizationId: params.organizationId,
        systemName,
        targetType: mapping.targetType,
        targetFingerprint: `skip:${policyCheck.reason}`,
        executionEventId: executionEvent.execution_event_id,
        publicationType: mapping.publicationType,
        templateKey: 'default_publication',
      })

      await supabase
        .from('proof_publications')
        .upsert(
          {
            organization_id: params.organizationId,
            system_name: systemName,
            target_type: mapping.targetType,
            target_fingerprint: null,
            execution_event_id: executionEvent.execution_event_id,
            publication_type: mapping.publicationType,
            idempotency_key: skipIdempotencyKey,
            status: 'skipped',
            detail_json: {
              skip_reason: policyCheck.reason,
              provider: systemName,
              connection_id: conn.id,
              destination_ref_present: false,
            },
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'idempotency_key' }
        )
      
      // Record skip metrics by reason
      if (policyCheck.reason === 'missing_destination') {
        await incrementProtocolMetric({
          metricName: 'default_publications_skipped_missing_destination_7d',
          organizationId: params.organizationId,
          externalSystem: systemName,
        })
      }
      if (policyCheck.reason?.startsWith('guardian_degraded')) {
        await incrementProtocolMetric({
          metricName: 'default_publications_skipped_guardian_degraded_7d',
          organizationId: params.organizationId,
          externalSystem: systemName,
        })
      }
      continue
    }

    // Get subject binding if available
    const { getSubjectBindings } = await import('@/lib/bindings/registry')
    const bindings = await getSubjectBindings(
      supabase,
      params.organizationId,
      operationalState.subject.type,
      operationalState.subject.fingerprint
    )
    const subjectBinding = bindings.find((b) => b.connectionId === conn.id)

    // Resolve default destination (with fallback logic)
    const resolution = await resolveDefaultDestination({
      provider: systemName as 'slack' | 'jira' | 'zendesk' | 'salesforce' | 'microsoft',
      connection: {
        id: conn.id,
        organizationId: params.organizationId,
        metadata: (conn.metadata || {}) as Record<string, unknown>,
      },
      guardianMode: guardianMode as 'normal' | 'degraded' | 'unsafe' | 'halted',
      subjectBinding: subjectBinding
        ? {
            connectionId: subjectBinding.connectionId!,
            providerHint: subjectBinding.providerHint,
          }
        : null,
    })

    if (!resolution.ok) {
      // Record skip in proof_publications with status='skipped'
      const skipIdempotencyKey = generateIdempotencyKey({
        organizationId: params.organizationId,
        systemName,
        targetType: mapping.targetType,
        targetFingerprint: `skip:${resolution.reason}`,
        executionEventId: executionEvent.execution_event_id,
        publicationType: mapping.publicationType,
        templateKey: 'default_publication',
      })

      await supabase
        .from('proof_publications')
        .upsert(
          {
            organization_id: params.organizationId,
            system_name: systemName,
            target_type: mapping.targetType,
            target_fingerprint: null,
            execution_event_id: executionEvent.execution_event_id,
            publication_type: mapping.publicationType,
            idempotency_key: skipIdempotencyKey,
            status: 'skipped',
            detail_json: {
              skip_reason: resolution.reason,
              provider: systemName,
              connection_id: conn.id,
              destination_ref_present: false,
            },
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'idempotency_key' }
        )
      continue
    }

    // Generate deterministic idempotency key
    const idempotencyKey = generateIdempotencyKey({
      organizationId: params.organizationId,
      systemName,
      targetType: mapping.targetType,
      targetFingerprint: resolution.ref,
      executionEventId: executionEvent.execution_event_id,
      publicationType: mapping.publicationType,
      templateKey: 'default_publication',
    })

    intents.push({
      organizationId: params.organizationId,
      systemName,
      targetType: mapping.targetType,
      targetFingerprint: resolution.ref,
      executionEventId: executionEvent.execution_event_id,
      publicationType: mapping.publicationType,
      templateKey: 'default_publication',
      verifyUrl,
      idempotencyKey,
      renderedBody: closureBlock,
      receiptHash: params.receiptHash ?? undefined,
      closureBlock,
    })

    // Record planned metric
    await incrementProtocolMetric({
      metricName: 'default_publications_planned_7d',
      organizationId: params.organizationId,
      externalSystem: systemName,
    })
  }

  return intents
}

/**
 * Enqueue publications via delivery queue.
 */
export async function enqueuePublications(intents: PublicationIntent[]): Promise<void> {
  const supabase = await createClient()

  for (const intent of intents) {
    // Phase 1: Upsert proof_publications record with status='planned'
    await supabase
      .from('proof_publications')
      .upsert(
        {
          organization_id: intent.organizationId,
          system_name: intent.systemName,
          target_type: intent.targetType,
          target_fingerprint: intent.targetFingerprint,
          execution_event_id: intent.executionEventId,
          publication_type: intent.publicationType,
          idempotency_key: intent.idempotencyKey,
          status: 'planned',
          attempts: 0,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'idempotency_key' }
      )

    // Build delivery payload
    const payload = {
      type: 'executionos.proof.reference',
      execution_event_id: intent.executionEventId,
      verify_url: intent.verifyUrl,
      idempotency_key: intent.idempotencyKey,
      organizationId: intent.organizationId,
      subject: {
        type: 'proof_publication',
        fingerprint: intent.idempotencyKey,
      },
      data: {
        system_name: intent.systemName,
        target_type: intent.targetType,
        target_fingerprint: intent.targetFingerprint,
        publication_type: intent.publicationType,
        template_key: intent.templateKey,
        rendered_body: intent.renderedBody,
        finality: 'firm', // Will be resolved from execution event in dispatcher if needed
        reliance: 'advisory', // Will be resolved from execution event in dispatcher if needed
        canonical: true, // From operational state
        receipt_hash: intent.receiptHash, // Optional receipt artifact hash
        apn_line: intent.apnLine, // APN line (if eligible)
        benefit_rollup_id: intent.benefitRollupId, // Reference to rollup
        closure_block: intent.closureBlock, // Closure block (APN v1.1) - statement + action + references + APN
      },
      _ppe_intent: {
        systemName: intent.systemName,
        targetType: intent.targetType,
        targetFingerprint: intent.targetFingerprint,
        publicationType: intent.publicationType,
        renderedBody: intent.renderedBody,
        executionEventId: intent.executionEventId,
        verifyUrl: intent.verifyUrl,
        templateKey: intent.templateKey,
      },
      occurredAt: new Date().toISOString(),
    }

    // Validate no PII
    try {
      validateNoPII(payload)
    } catch (error: any) {
      console.error('[PPE] PII validation failed:', error.message)
      await markPublicationOutcome(intent.idempotencyKey, 'failed', error.message)
      continue
    }

    // Track counterparty encounter (best-effort)
    try {
      const counterpartyFingerprint = deriveCounterpartyFingerprint({
        adapterSystemAccountId: intent.targetFingerprint,
      })

      await recordCounterpartyEncounter({
        organizationId: intent.organizationId,
        counterpartyFingerprint,
        executionEventId: intent.executionEventId,
        encounterType: 'proof_propagated',
      })
    } catch {
      // Tracking is best-effort, don't fail publication
    }

    // Phase 2: Enqueue delivery (use deliveries queue for retry/backoff)
    const deliverySecret = process.env.EXECUTIONOS_DELIVERY_SECRET || process.env.EXECUTIONOS_LEDGER_SIGNING_SECRET
    let deliveryId: string | null = null
    try {
      deliveryId = await enqueueDelivery({
        organizationId: intent.organizationId,
        destinationType: 'webhook', // Proof publications use webhook delivery type
        destinationUrl: `ppe://${intent.systemName}/${intent.targetType}/${intent.targetFingerprint}`,
        payload: {
          ...payload,
          idempotency_key: intent.idempotencyKey,
          _ppe_intent: {
            systemName: intent.systemName,
            targetType: intent.targetType,
            targetFingerprint: intent.targetFingerprint,
            publicationType: intent.publicationType,
            renderedBody: intent.renderedBody,
            executionEventId: intent.executionEventId,
            verifyUrl: intent.verifyUrl,
            templateKey: intent.templateKey,
          },
        },
        idempotencyKey: intent.idempotencyKey,
        secret: deliverySecret || undefined,
      })

      // Phase 3: Update proof_publication with status='queued' and delivery_id
      if (deliveryId) {
        await supabase
          .from('proof_publications')
          .update({
            status: 'queued',
            delivery_id: deliveryId,
            updated_at: new Date().toISOString(),
          })
          .eq('idempotency_key', intent.idempotencyKey)
      }
    } catch (error: unknown) {
      // If enqueue fails, keep status='planned' for retry by cron
      const errMsg = error instanceof Error ? error.message : 'unknown_error'
      console.error('[PPE] Delivery enqueue failed, keeping planned:', errMsg)
      await supabase
        .from('proof_publications')
        .update({
          last_error: errMsg,
          updated_at: new Date().toISOString(),
        })
        .eq('idempotency_key', intent.idempotencyKey)
    }
  }
}

/**
 * Mark publication outcome.
 */
export async function markPublicationOutcome(
  idempotencyKey: string,
  status: 'sent' | 'failed' | 'skipped_idempotent',
  error?: string,
  externalReceiptId?: string
): Promise<void> {
  const supabase = await createClient()

  await supabase
    .from('proof_publications')
    .update({
      status,
      last_error: error || null,
      external_receipt_id: externalReceiptId || null,
      sent_at: status === 'sent' ? new Date().toISOString() : null,
      updated_at: new Date().toISOString(),
    })
    .eq('idempotency_key', idempotencyKey)
}

/**
 * Generate deterministic idempotency key.
 * Exported for testing.
 */
export function generateIdempotencyKey(params: {
  organizationId: string
  systemName: string
  targetType: string
  targetFingerprint: string
  executionEventId: string
  publicationType: string
  templateKey: string
}): string {
  const input = `${params.organizationId}:${params.systemName}:${params.targetType}:${params.targetFingerprint}:${params.executionEventId}:${params.publicationType}:${params.templateKey}`
  return createHash('sha256').update(input).digest('hex')
}

/**
 * Render template with variables.
 */
function renderTemplate(template: string, vars: Record<string, string>): string {
  let rendered = template
  for (const [key, value] of Object.entries(vars)) {
    rendered = rendered.replace(new RegExp(`\\{${key}\\}`, 'g'), value)
  }
  return rendered
}
