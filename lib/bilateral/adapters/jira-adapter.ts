/**
 * COUNTERPARTY ADOPTION LAYER — Jira adapter (proof-of-concept)
 * action = close_ticket_confirmed; idempotent; records ActionRecord + enforcement_confirmation.
 * Implements RemediationAdapter for EEL remediation engine.
 */

import { createClient } from '@/lib/supabase/server'
import { recordAdapterAction } from '../action-adapters'
import type { RemediationAdapter, AdapterExecutePayload, AdapterExecuteResult } from '../adapter-registry'

const JIRA_ACTION = 'jira.close_ticket_confirmed'

export const jiraRemediationAdapter: RemediationAdapter = {
  supportsAction(actionKey: string): boolean {
    return actionKey === JIRA_ACTION || actionKey === 'close_ticket_confirmed'
  },
  async execute(
    actionKey: string,
    payload: AdapterExecutePayload,
    idempotencyKey: string
  ): Promise<AdapterExecuteResult> {
    const adapterId = payload.adapterId ?? ''
    const contextId = payload.contextId ?? ''
    const configRef = payload.configRef
    try {
      const result = await executeJiraCloseTicket(
        adapterId,
        contextId,
        idempotencyKey,
        configRef
      )
      return {
        outcome: result === 'executed' ? 'executed' : 'skipped_idempotent',
        externalRef: configRef,
      }
    } catch (e) {
      return {
        outcome: 'error',
        details: { error: (e as Error).message },
      }
    }
  },
}

export async function executeJiraCloseTicket(
  adapterId: string,
  authoritativeStateId: string,
  idempotencyKey: string,
  configRef?: string
): Promise<'executed' | 'skipped_idempotent'> {
  const supabase = await createClient()
  const { data: existing } = await supabase
    .from('adapter_action_records')
    .select('id, outcome')
    .eq('idempotency_key', idempotencyKey)
    .single()

  if (existing) {
    await recordAdapterAction(
      adapterId,
      authoritativeStateId,
      'close_ticket_confirmed',
      idempotencyKey,
      'skipped_idempotent'
    )
    return 'skipped_idempotent'
  }

  const baseUrl = process.env.JIRA_BASE_URL ?? process.env.EXECUTIONOS_JIRA_BASE_URL
  const token = process.env.JIRA_API_TOKEN ?? process.env.EXECUTIONOS_JIRA_API_TOKEN
  const ticketId = configRef

  if (!baseUrl || !token || !ticketId) {
    await recordAdapterAction(
      adapterId,
      authoritativeStateId,
      'close_ticket_confirmed',
      idempotencyKey,
      'error',
      undefined,
      'Jira config missing (JIRA_BASE_URL, JIRA_API_TOKEN, ticket ref)'
    )
    throw new Error('Jira adapter config missing')
  }

  try {
    const res = await fetch(`${baseUrl.replace(/\/$/, '')}/rest/api/3/issue/${ticketId}/transitions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Basic ${Buffer.from(`:${token}`).toString('base64')}`,
      },
      body: JSON.stringify({
        transition: { id: '31' },
      }),
    })

    if (!res.ok) {
      const err = await res.text()
      await recordAdapterAction(
        adapterId,
        authoritativeStateId,
        'close_ticket_confirmed',
        idempotencyKey,
        'error',
        undefined,
        err
      )
      throw new Error(err)
    }

    await recordAdapterAction(
      adapterId,
      authoritativeStateId,
      'close_ticket_confirmed',
      idempotencyKey,
      'executed',
      ticketId
    )
    return 'executed'
  } catch (e) {
    await recordAdapterAction(
      adapterId,
      authoritativeStateId,
      'close_ticket_confirmed',
      idempotencyKey,
      'error',
      undefined,
      (e as Error).message
    )
    throw e
  }
}
