/**
 * VNEL — Process accepted delegation intents and emit completion callbacks.
 * Enqueue into "execution engine": for now we simulate completion and send webhook.
 * LICL: evaluate coverage eligibility and record covered_executions; update risk_pool_metrics.
 */

import { createClient } from '@/lib/supabase/server'
import { emitDelegationCompletion, getDelegationCallbackUrl } from './delegation-completion'
import { evaluateCoverageEligibility, recordCoveredExecution } from '@/lib/licl/coverage-engine'
import { updateRiskPoolMetrics } from '@/lib/licl/risk-pool'

/**
 * Process one accepted delegation intent: execute real actions via connectors, then mark completed.
 * On confirmed delegation: evaluate coverage, store covered_executions, update risk pool.
 */
export async function processOneDelegatedIntent(trackingId: string): Promise<void> {
  const supabase = await createClient()
  const { data: intent } = await supabase
    .from('delegation_intents')
    .select('id, organization_id, external_system, workflow_name, subject_type, subject_fingerprint, intended_action, status, metadata')
    .eq('tracking_id', trackingId)
    .single()

  if (!intent || (intent as any).status !== 'accepted') return

  const row = intent as any
  
  // Check if organization has active connection for the external system
  const { getActiveConnection, getConnectorClient } = await import('@/lib/execution-connectors/registry')
  const connection = await getActiveConnection(row.organization_id, row.external_system.toLowerCase() as any)
  
  if (!connection) {
    // Set status to review with reason "CONNECT_REQUIRED"
    await supabase
      .from('delegation_intents')
      .update({
        status: 'review',
        updated_at: new Date().toISOString(),
      })
      .eq('id', row.id)
    return
  }

  // Get workflow execution map
  const { getAdapterActionsForWorkflow } = await import('./workflow-execution-map')
  const adapterActions = getAdapterActionsForWorkflow(
    row.workflow_name,
    row.external_system,
    row.intended_action
  )

  if (adapterActions.length === 0) {
    // No adapter actions mapped, mark as completed (legacy behavior)
    const now = new Date().toISOString()
    await supabase
      .from('delegation_intents')
      .update({
        status: 'completed',
        final_state: 'completed',
        completed_at: now,
        updated_at: now,
      })
      .eq('id', row.id)
    return
  }

  // Check protocol safety gates
  const { getSystemProtocolMode } = await import('@/lib/guardian/mode')
  const { computeExecutionPermission } = await import('@/lib/execution-connectors/execution-policy')
  const guardianState = await getSystemProtocolMode()
  
  // Get operational state if available
  let operationalState: any = undefined
  try {
    const { data: authState } = await supabase
      .from('authoritative_states')
      .select('finality, assumed, reliance, canonical, authority_stage')
      .eq('organization_id', row.organization_id)
      .eq('subject_type', row.subject_type)
      .eq('subject_fingerprint', row.subject_fingerprint)
      .order('created_at', { ascending: false })
      .limit(1)
      .single()
    
    if (authState) {
      operationalState = {
        finality: authState.finality,
        assumed: authState.assumed,
        reliance: authState.reliance,
        canonical: authState.canonical,
        authorityStage: authState.authority_stage,
      }
    }
  } catch {
    // Operational state not available, continue
  }

  // Get workflow execution mode
  const { data: workflow } = await supabase
    .from('delegated_workflows')
    .select('execution_mode')
    .eq('organization_id', row.organization_id)
    .eq('external_system', row.external_system)
    .eq('workflow_name', row.workflow_name)
    .single()

  const workflowExecutionMode = (workflow as any)?.execution_mode || 'execute'

  // Compute execution permission
  const permission = computeExecutionPermission({
    guardianMode: guardianState.mode,
    operationalState,
    workflowExecutionMode,
    intendedAdapterActions: adapterActions,
    connectionStatus: connection.status,
  })

  if (permission.allowedActions.length === 0 && adapterActions.length > 0) {
    await supabase
      .from('delegation_intents')
      .update({
        status: 'review',
        updated_at: new Date().toISOString(),
      })
      .eq('id', row.id)

    const { recordConnectorEvent } = await import('@/lib/execution-connectors/events')
    if (permission.reasonCodes.includes('guardian_blocked')) {
      await recordConnectorEvent(connection.id, 'execute_fail', { reason: 'guardian_blocked' })
    }
    if (permission.reasonCodes.includes('assumed_state')) {
      await recordConnectorEvent(connection.id, 'execute_fail', { reason: 'execute_skipped_assumed' })
    }

    if (permission.reasonCodes.includes('assumed_state') || permission.reasonCodes.includes('must_rely')) {
      try {
        const { createOperationalViolation } = await import('@/lib/enforcement/violations')
        await createOperationalViolation({
          organizationId: row.organization_id,
          externalSystem: row.external_system,
          workflowName: row.workflow_name,
          subjectType: row.subject_type,
          subjectFingerprint: row.subject_fingerprint,
          violationType: 'counterfactual_execution',
          description: permission.blockedActions.map(b => b.action).join(', ') || 'assumed_state_or_must_rely',
          severity: 'warning',
          metadata: { autoResolutionPossible: false },
        })
      } catch (e) {
        console.warn('[VNEL] Failed to record violation:', e)
      }
    }
    return
  }

  // Filter adapter actions to only allowed ones
  const allowedAdapterActions = adapterActions.filter((aa) =>
    permission.allowedActions.includes(aa.action)
  )

  // Execute adapter actions
  const client = await getConnectorClient(connection.id)
  if (!client) {
    await supabase
      .from('delegation_intents')
      .update({
        status: 'error',
        updated_at: new Date().toISOString(),
      })
      .eq('id', row.id)
    return
  }

  let closureBlock: string | undefined
  let executionEventId: string | undefined
  let receiptHash: string | undefined
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://app.executeos.com'

  try {
    const { data: executionEvent } = await supabase
      .from('execution_events')
      .select('execution_event_id, finality_level, reliance_level, canonical')
      .eq('organization_id', row.organization_id)
      .eq('subject_type', row.subject_type)
      .eq('subject_fingerprint', row.subject_fingerprint)
      .order('created_at', { ascending: false })
      .limit(1)
      .single()

    if (executionEvent?.execution_event_id && executionEvent.canonical && (executionEvent.finality_level === 'firm' || executionEvent.finality_level === 'irreversible')) {
      const eid = executionEvent.execution_event_id
      executionEventId = eid
      const { buildClosureBlock } = await import('@/lib/execution-connectors/closure-block')
      const block = buildClosureBlock({
        executionEventId: eid,
        state: row.intended_action || 'completed',
        finality: (executionEvent.finality_level as 'soft' | 'firm' | 'irreversible') || 'firm',
        canonical: !!executionEvent.canonical,
        assumed: !!operationalState?.assumed,
        reliance: (executionEvent.reliance_level as 'advisory' | 'safe_to_rely' | 'must_rely') || 'advisory',
        authorityStage: (operationalState?.authorityStage as 'advisory' | 'blocking' | 'native') || 'advisory',
        receiptHash: receiptHash ?? null,
        settlementId: null,
        verifyUrl: `${baseUrl}/verify/event/${eid}`,
      })
      closureBlock = block.compact
    }
  } catch (error) {
    console.warn('[VNEL] Closure block computation failed:', error)
  }

  const { buildConnectorIdempotencyKey, findConnectorActionRecord, recordConnectorActionRecord } =
    await import('@/lib/execution-connectors/idempotency')

  const results: Array<{ success: boolean; externalId?: string; error?: string }> = []
  for (const adapterAction of allowedAdapterActions) {
    const actionKey = `${connection.systemName}.${adapterAction.action}`
    const idempotencyKey = buildConnectorIdempotencyKey({
      connectionId: connection.id,
      actionKey,
      externalRecordId: null,
      executionEventId: executionEventId ?? undefined,
    })

    const existing = await findConnectorActionRecord(connection.id, idempotencyKey)
    if (existing) {
      results.push({
        success: existing.outcome === 'completed',
        externalId: undefined,
      })
      continue
    }

    const params = {
      ...adapterAction.params,
      issueKey: row.metadata?.issueKey || row.subject_fingerprint,
      ticketId: row.metadata?.ticketId || row.subject_fingerprint,
      channelId: row.metadata?.channelId,
    }

    const result = await client.executeAction(adapterAction.action, params, {
      executionEventId,
      receiptHash,
      closureBlock,
    })

    const outcome = result.success ? 'completed' as const : 'failed' as const
    const detail: Record<string, unknown> = {}
    if (result.error && !result.success) {
      detail.error_code = 'execution_failed'
      detail.error_message_safe = result.error.replace(/token|secret|password|api[_-]?key/gi, '[REDACTED]')
    }

    const { recordConnectorEvent } = await import('@/lib/execution-connectors/events')
    await recordConnectorEvent(
      connection.id,
      result.success ? 'execute_ok' : 'execute_fail',
      { action: adapterAction.action, ...detail }
    )

    try {
      await recordConnectorActionRecord({
        connectionId: connection.id,
        idempotencyKey,
        executionEventId: executionEventId ?? null,
        receiptHash: receiptHash ?? null,
        actionKey,
        externalRecordId: result.externalId ?? null,
        outcome,
        detail,
      })
    } catch (e: unknown) {
      const err = e as { code?: string }
      if (err?.code === '23505') {
        results.push({ success: outcome === 'completed', externalId: result.externalId })
        continue
      }
      throw e
    }

    if (!result.success && result.error) {
      const err = result.error
      const isAuth = /401|unauthorized|invalid_grant|token.*expired|token.*invalid/i.test(err)
      const isTransient = /429|50[23]|500|timeout|econnreset/i.test(err)
      const { enqueueConnectorExecution } = await import('@/lib/execution-connectors/execution-queue')
      const payloadJson = {
        action: adapterAction.action,
        params: { ...params },
        closureBlock: closureBlock ?? undefined,
        executionEventId: executionEventId ?? undefined,
        receiptHash: receiptHash ?? undefined,
      }
      if (isAuth) {
        await supabase
          .from('org_connections')
          .update({ status: 'needs_reauth', last_error_code: err.slice(0, 100), updated_at: new Date().toISOString() })
          .eq('id', connection.id)
        await enqueueConnectorExecution({
          connectionId: connection.id,
          executionEventId: executionEventId ?? null,
          actionKey,
          idempotencyKey,
          payloadJson,
          status: 'blocked_needs_reauth',
          lastErrorCode: err.replace(/token|secret|password/gi, '[REDACTED]').slice(0, 100),
        })
      } else if (isTransient) {
        await enqueueConnectorExecution({
          connectionId: connection.id,
          executionEventId: executionEventId ?? null,
          actionKey,
          idempotencyKey,
          payloadJson,
          status: 'queued',
          lastErrorCode: err.replace(/token|secret|password/gi, '[REDACTED]').slice(0, 100),
        })
      }
    }

    results.push(result)
  }

  // Check if all actions succeeded
  const allSucceeded = results.every(r => r.success)
  
  const now = new Date().toISOString()
  if (allSucceeded) {
    await supabase
      .from('delegation_intents')
      .update({
        status: 'completed',
        final_state: 'completed',
        completed_at: now,
        updated_at: now,
      })
      .eq('id', row.id)

    // Record evidence ledger entry
    try {
      const { appendEvidenceLedgerEntry } = await import('@/lib/rrl/evidence-ledger')
      await appendEvidenceLedgerEntry({
        organizationId: row.organization_id,
        recordType: 'execution',
        referenceId: row.id,
        payload: {
          tracking_id: trackingId,
          workflow: row.workflow_name,
          subject_type: row.subject_type,
          subject_fingerprint: row.subject_fingerprint,
          execution_event_id: executionEventId,
        },
      })
    } catch (e) {
      console.warn('[RRL] evidence ledger append failed', e)
    }

    // Emit completion callback
    const callbackUrl = await getDelegationCallbackUrl(row.organization_id)
    if (callbackUrl) {
      await emitDelegationCompletion({
        trackingId,
        organizationId: row.organization_id,
        subjectType: row.subject_type,
        subjectFingerprint: row.subject_fingerprint,
        finalState: 'completed',
        confidence: 0.95,
        authoritative: true,
        eventType: 'execution.delegated.completed',
        callbackUrl,
      })
    }

    // LICL: evaluate coverage (enforce mode only); record covered_executions
    const { data: dw } = await supabase
      .from('delegated_workflows')
      .select('execution_mode')
      .eq('organization_id', row.organization_id)
      .eq('external_system', row.external_system)
      .eq('workflow_name', row.workflow_name)
      .single()

    const executionMode = (dw as any)?.execution_mode ?? 'execute'
    const verification = { independenceClasses: ['delegation'], classCount: 2 }
    const eligibility = await evaluateCoverageEligibility({
      organizationId: row.organization_id,
      delegationIntentId: row.id,
      subjectType: row.subject_type,
      subjectFingerprint: row.subject_fingerprint,
      externalSystem: row.external_system,
      workflowName: row.workflow_name,
      executionMode,
      verification,
      confidence: 0.95,
      trustTier: 0.8,
    })

    if (eligibility.covered && eligibility.coverage_id) {
      const coveredId = await recordCoveredExecution({
        delegationIntentId: row.id,
        coverageId: eligibility.coverage_id,
        covered: true,
        coverageAmount: eligibility.coverage_amount,
        riskScore: 0.05,
      })
      await updateRiskPoolMetrics(row.organization_id, { newCoveredExecution: true })
      try {
        const { appendEvidenceLedgerEntry } = await import('@/lib/rrl/evidence-ledger')
        await appendEvidenceLedgerEntry({
          organizationId: row.organization_id,
          recordType: 'coverage',
          referenceId: coveredId,
          payload: { delegation_intent_id: row.id, coverage_amount: eligibility.coverage_amount },
        })
      } catch (e) {
        console.warn('[RRL] evidence ledger coverage append failed', e)
      }
    }

    // Increase automated_transactions
    await supabase.from('network_acceptance_events').insert({
      subject_type: row.subject_type,
      automated_transactions: 1,
      prevented_manual_reviews: 0,
      prevented_disputes: 0,
    })
  } else {
    // Record failure but keep persistent case open for auto retry
    await supabase
      .from('delegation_intents')
      .update({
        status: 'failed',
        updated_at: now,
      })
      .eq('id', row.id)
    
    // Emit delegated.failed with safe reason code (no secrets)
    const callbackUrl = await getDelegationCallbackUrl(row.organization_id)
    if (callbackUrl) {
      await emitDelegationCompletion({
        trackingId,
        organizationId: row.organization_id,
        subjectType: row.subject_type,
        subjectFingerprint: row.subject_fingerprint,
        finalState: 'failed',
        confidence: 0.0,
        authoritative: false,
        eventType: 'execution.delegated.failed',
        callbackUrl,
      })
    }
    return
  }

  try {
    const { appendEvidenceLedgerEntry } = await import('@/lib/rrl/evidence-ledger')
    await appendEvidenceLedgerEntry({
      organizationId: row.organization_id,
      recordType: 'execution',
      referenceId: row.id,
      payload: { tracking_id: trackingId, workflow: row.workflow_name, subject_type: row.subject_type, subject_fingerprint: row.subject_fingerprint },
    })
  } catch (e) {
    console.warn('[RRL] evidence ledger append failed', e)
  }

  const callbackUrl = await getDelegationCallbackUrl(row.organization_id)
  if (callbackUrl) {
    await emitDelegationCompletion({
      trackingId,
      organizationId: row.organization_id,
      subjectType: row.subject_type,
      subjectFingerprint: row.subject_fingerprint,
      finalState: 'completed',
      confidence: 0.95,
      authoritative: true,
      eventType: 'execution.delegated.completed',
      callbackUrl,
    })
  }

  // LICL: evaluate coverage (enforce mode only); record covered_executions
  const { data: dw } = await supabase
    .from('delegated_workflows')
    .select('execution_mode')
    .eq('organization_id', row.organization_id)
    .eq('external_system', row.external_system)
    .eq('workflow_name', row.workflow_name)
    .single()

  const executionMode = (dw as any)?.execution_mode ?? 'execute'
  const verification = { independenceClasses: ['delegation'], classCount: 2 }
  const eligibility = await evaluateCoverageEligibility({
    organizationId: row.organization_id,
    delegationIntentId: row.id,
    subjectType: row.subject_type,
    subjectFingerprint: row.subject_fingerprint,
    externalSystem: row.external_system,
    workflowName: row.workflow_name,
    executionMode,
    verification,
    confidence: 0.95,
    trustTier: 0.8,
  })

  if (eligibility.covered && eligibility.coverage_id) {
    const coveredId = await recordCoveredExecution({
      delegationIntentId: row.id,
      coverageId: eligibility.coverage_id,
      covered: true,
      coverageAmount: eligibility.coverage_amount,
      riskScore: 0.05,
    })
    await updateRiskPoolMetrics(row.organization_id, { newCoveredExecution: true })
    try {
      const { appendEvidenceLedgerEntry } = await import('@/lib/rrl/evidence-ledger')
      await appendEvidenceLedgerEntry({
        organizationId: row.organization_id,
        recordType: 'coverage',
        referenceId: coveredId,
        payload: { delegation_intent_id: row.id, coverage_amount: eligibility.coverage_amount },
      })
    } catch (e) {
      console.warn('[RRL] evidence ledger coverage append failed', e)
    }
  }

  // Section 7: increase automated_transactions
  await supabase.from('network_acceptance_events').insert({
    subject_type: row.subject_type,
    automated_transactions: 1,
    prevented_manual_reviews: 0,
    prevented_disputes: 0,
  })
}

/**
 * Fire-and-forget: enqueue delegated operation for execution (runner will complete and callback).
 */
export function enqueueDelegatedOperation(trackingId: string): Promise<void> {
  return processOneDelegatedIntent(trackingId)
}
