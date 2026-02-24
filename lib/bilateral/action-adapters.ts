/**
 * COUNTERPARTY ADOPTION LAYER — Action adapters
 * triggerAutoAcceptActions: choose adapter by system_name, execute with idempotency, respect dispute override.
 */

import { createClient } from '@/lib/supabase/server'
import { isExecutionOsFinal } from './dispute-override'

export async function triggerAutoAcceptActions(
  organizationId: string,
  counterpartyLinkId: string,
  authoritativeStateId: string,
  actions: Array<{ systemName: string; action: string }>
): Promise<{ executed: number; skipped: number; errors: string[] }> {
  const supabase = await createClient()
  let executed = 0
  let skipped = 0
  const errors: string[] = []

  for (const { systemName, action } of actions) {
    const { data: adapter } = await supabase
      .from('counterparty_action_adapters')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('system_name', systemName)
      .eq('status', 'enabled')
      .single()

    if (!adapter) {
      skipped++
      continue
    }

    const allowed = (adapter.allowed_actions as string[]) ?? []
    if (!allowed.includes(action)) {
      skipped++
      continue
    }

    const subjectType = (adapter as any).subject_type ?? 'service_access'
    const final = await isExecutionOsFinal(organizationId, subjectType)
    if (!final) {
      skipped++
      continue
    }

    const minConf = parseFloat(adapter.min_confidence ?? 0.85)
    const idempotencyKey = `${authoritativeStateId}:${action}`

    const { executeJiraCloseTicket } = await import('./adapters/jira-adapter')
    if (systemName === 'jira' && action === 'close_ticket_confirmed') {
      try {
        const outcome = await executeJiraCloseTicket(
          adapter.id,
          authoritativeStateId,
          idempotencyKey,
          adapter.config_ref
        )
        if (outcome === 'executed') executed++
        else skipped++
      } catch (e) {
        errors.push((e as Error).message)
      }
    }
  }

  return { executed, skipped, errors }
}

export async function recordAdapterAction(
  adapterId: string,
  authoritativeStateId: string,
  actionType: string,
  idempotencyKey: string,
  outcome: 'executed' | 'skipped_idempotent' | 'skipped_policy' | 'error',
  externalId?: string,
  errorMessage?: string
): Promise<void> {
  const supabase = await createClient()
  await supabase.from('adapter_action_records').upsert(
    {
      adapter_id: adapterId,
      authoritative_state_id: authoritativeStateId,
      action_type: actionType,
      idempotency_key: idempotencyKey,
      outcome,
      external_id: externalId,
      error_message: errorMessage,
    },
    { onConflict: 'idempotency_key' }
  )
}
