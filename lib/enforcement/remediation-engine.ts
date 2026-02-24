/**
 * ECONOMIC ENFORCEMENT LAYER — Remediation engine (production-hardened)
 * Adapter-driven reversal via registry; strategy selection by system/confidence/dispute override; idempotency.
 */

import { createClient } from '@/lib/supabase/server'
import { createDisputeResolutionCase, updateDisputeStatus } from '@/lib/authority/dispute'
import { getAdapter, registerAdapter } from '@/lib/bilateral/adapter-registry'
import { jiraRemediationAdapter } from '@/lib/bilateral/adapters/jira-adapter'
import { getDisputeFallbackMode } from '@/lib/bilateral/dispute-override'
import { recordAdapterAction } from '@/lib/bilateral/action-adapters'
import { getAuthoritativeState } from '@/lib/authority/authority-service'
import type { SubjectType } from '@/lib/authority/types'

registerAdapter('jira', jiraRemediationAdapter)

export async function runRemediationForViolation(
  violationId: string,
  organizationId: string
): Promise<{ reversalAttempted: boolean; disputeCreated: boolean; error?: string }> {
  const supabase = await createClient()
  const { data: v } = await supabase
    .from('operational_violations')
    .select('*')
    .eq('id', violationId)
    .single()

  if (!v) return { reversalAttempted: false, disputeCreated: false, error: 'Violation not found' }

  const subjectType = (v as any).subject_type
  const workflowName = (v as any).workflow_name
  const subjectFingerprint = (v as any).subject_fingerprint
  const performedAction = (v as any).performed_action
  const autoResolutionPossible = (v as any).auto_resolution_possible
  const externalSystem = (v as any).external_system

  let reversalAttempted = false
  let disputeCreated = false

  const { data: strategy } = await supabase
    .from('remediation_strategies')
    .select('*')
    .eq('subject_type', subjectType)
    .eq('workflow_name', workflowName)
    .single()

  const adapterAction = (strategy as any)?.adapter_action ?? (strategy as any)?.reversal_action
  const systemName = (strategy as any)?.system_name ?? 'jira'
  const minConfidence = Number((strategy as any)?.min_confidence ?? 0.7)
  const requiresDisputeOverride = Boolean((strategy as any)?.requires_dispute_override)

  const fallbackMode = await getDisputeFallbackMode(organizationId, subjectType as SubjectType)
  if (requiresDisputeOverride && fallbackMode === 'manual_review') {
    await supabase
      .from('operational_violations')
      .update({ status: 'remediating', updated_at: new Date().toISOString() })
      .eq('id', violationId)
    const disputeId = await createDisputeResolutionCase({
      organizationId,
      originalDecision: 'deny',
      contradictionReason: `Action ${performedAction} without valid state; violation ${violationId}; manual review required (dispute override).`,
      remediationSteps: ['Manual remediation required'],
    })
    disputeCreated = !!disputeId
    return { reversalAttempted: false, disputeCreated }
  }

  if (autoResolutionPossible && adapterAction) {
    const systemMatch = !(strategy as any)?.system_name || (strategy as any).system_name === externalSystem
    if (!systemMatch) {
      await supabase
        .from('operational_violations')
        .update({ status: 'remediating', updated_at: new Date().toISOString() })
        .eq('id', violationId)
      const disputeId = await createDisputeResolutionCase({
        organizationId,
        originalDecision: 'deny',
        contradictionReason: `Action ${performedAction} without valid state; violation ${violationId}`,
        remediationSteps: ['No matching adapter strategy'],
      })
      disputeCreated = !!disputeId
      return { reversalAttempted: false, disputeCreated }
    }

    const authState = await getAuthoritativeState(organizationId, subjectType as SubjectType, subjectFingerprint)
    const confidence = authState?.confidence ?? 0
    if (confidence < minConfidence) {
      await supabase
        .from('operational_violations')
        .update({ status: 'remediating', updated_at: new Date().toISOString() })
        .eq('id', violationId)
      const disputeId = await createDisputeResolutionCase({
        organizationId,
        originalDecision: 'deny',
        contradictionReason: `Action ${performedAction}; confidence ${confidence} < min ${minConfidence}`,
        remediationSteps: ['Manual review required'],
      })
      disputeCreated = !!disputeId
      return { reversalAttempted: false, disputeCreated }
    }

    const adapter = getAdapter(systemName)
    if (adapter && adapter.supportsAction(adapterAction)) {
      const { data: adapterRow } = await supabase
        .from('counterparty_action_adapters')
        .select('id, config_ref')
        .eq('organization_id', organizationId)
        .eq('system_name', systemName)
        .eq('status', 'enabled')
        .single()

      const adapterId = (adapterRow as any)?.id ?? ''
      const configRef = (adapterRow as any)?.config_ref
      const idempotencyKey = `violation:${violationId}:${adapterAction}`

      const result = await adapter.execute(
        adapterAction,
        {
          organizationId,
          subjectType,
          subjectFingerprint,
          contextId: `violation-${violationId}`,
          adapterId,
          configRef,
        },
        idempotencyKey
      )

      if (adapterId && result.outcome !== 'error') {
        await recordAdapterAction(
          adapterId,
          `violation-${violationId}`,
          adapterAction,
          idempotencyKey,
          result.outcome === 'executed' ? 'executed' : 'skipped_idempotent',
          result.externalRef
        )
      }
      reversalAttempted = result.outcome === 'executed'
    }
  }

  await supabase
    .from('operational_violations')
    .update({ status: reversalAttempted ? 'resolved' : 'remediating', updated_at: new Date().toISOString() })
    .eq('id', violationId)

  let disputeId: string | null = null
  try {
    disputeId = await createDisputeResolutionCase({
      organizationId,
      originalDecision: 'deny',
      contradictionReason: `Action ${performedAction} performed without valid ExecutionOS state; violation ${violationId}`,
      remediationSteps: adapterAction ? [`Automatic reversal: ${adapterAction}`] : ['Manual remediation required'],
    })
    disputeCreated = !!disputeId
    if (reversalAttempted && disputeId) {
      await updateDisputeStatus(disputeId, 'resolved')
    }
  } catch (e) {
    console.warn('Dispute creation failed:', e)
  }

  return { reversalAttempted, disputeCreated }
}

export async function escalateStaleRemediations(): Promise<number> {
  const supabase = await createClient()
  const { data: strategies } = await supabase.from('remediation_strategies').select('escalation_after_hours')
  const maxHours = Math.max(24, ...(strategies ?? []).map((s: any) => s.escalation_after_hours ?? 24))
  const cutoff = new Date(Date.now() - maxHours * 60 * 60 * 1000)

  const { data: open } = await supabase
    .from('operational_violations')
    .select('id')
    .eq('status', 'remediating')
    .lt('updated_at', cutoff.toISOString())

  for (const row of open ?? []) {
    await supabase
      .from('operational_violations')
      .update({ status: 'escalated', updated_at: new Date().toISOString() })
      .eq('id', (row as any).id)
  }
  return (open ?? []).length
}
