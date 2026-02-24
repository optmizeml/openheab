/**
 * ECONOMIC ENFORCEMENT LAYER — Post-transaction monitor
 * Re-check transaction intents after execution; if decision was review/deny but action happened, mark violation and trigger remediation.
 */

import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createOperationalViolation } from '@/lib/enforcement/violations'
import { runRemediationForViolation } from '@/lib/enforcement/remediation-engine'
import { recordCostEvent } from '@/lib/enforcement/economic-impact'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const

export const dynamic = 'force-dynamic'
export const maxDuration = 120

/**
 * Detect intents where decision was review/deny but external system may have proceeded.
 * Uses transaction_intents.organization_id when creating violations; infers from authoritative_states if missing.
 */
export async function GET() {
  const supabase = await createClient()
  const since = new Date(Date.now() - 60 * 60 * 1000)
  const { data: intents } = await supabase
    .from('transaction_intents')
    .select('id, organization_id, external_system, subject_type, subject_fingerprint, intended_action, decision, requested_at')
    .in('decision', ['review', 'deny'])
    .gte('requested_at', since.toISOString())

  let violationsCreated = 0
  let remediationsTriggered = 0

  for (const intent of intents ?? []) {
    const ext = intent as any
    const intentId = ext.id
    let organizationId = ext.organization_id ?? null
    const externalSystem = ext.external_system
    const subjectType = ext.subject_type
    const subjectFingerprint = ext.subject_fingerprint
    const intendedAction = ext.intended_action

    if (!organizationId) {
      const { data: state } = await supabase
        .from('authoritative_states')
        .select('organization_id')
        .eq('subject_type', subjectType)
        .eq('subject_fingerprint', subjectFingerprint)
        .order('verified_at', { ascending: false })
        .limit(1)
        .single()
      organizationId = (state as any)?.organization_id ?? null
    }

    const riskLevel = !organizationId ? 'high' : ext.decision === 'deny' ? 'high' : 'medium'

    const { data: existing } = await supabase
      .from('operational_violations')
      .select('id')
      .eq('transaction_intent_id', intentId)
      .single()

    if (existing) continue

    const violationId = await createOperationalViolation({
      organizationId: organizationId ?? '',
      violationType: 'bypassed_executionos',
      subjectType,
      subjectFingerprint,
      description: [externalSystem, 'post-check', intendedAction].filter(Boolean).join(' — ') || 'Post-check violation',
      severity: riskLevel === 'high' ? 'critical' : 'warning',
      metadata: {
        externalSystem,
        workflowName: 'post-check',
        performedAction: intendedAction,
        transactionIntentId: intentId,
        recommendedResolution: 'Revert or remediate per remediation strategy',
        autoResolutionPossible: !!organizationId,
      },
    })
    violationsCreated++

    await recordCostEvent(externalSystem, 'violation', { violationCount: 1 })

    if (organizationId) {
      const rem = await runRemediationForViolation(violationId, organizationId)
      if (rem.reversalAttempted || rem.disputeCreated) remediationsTriggered++
    }
  }

  return NextResponse.json({
    intents_checked: intents?.length ?? 0,
    violations_created: violationsCreated,
    remediations_triggered: remediationsTriggered,
  })
}
