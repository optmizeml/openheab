/**
 * EEL — Adapter registry: register by system_name, execute by canonical action key.
 * All remediation reversal traffic goes through adapters that implement this interface.
 */

export interface AdapterExecutePayload {
  organizationId: string
  subjectType: string
  subjectFingerprint: string
  contextId: string
  /** From counterparty_action_adapters when running remediation */
  adapterId?: string
  configRef?: string
  [k: string]: unknown
}

export interface AdapterExecuteResult {
  outcome: 'executed' | 'skipped_idempotent' | 'skipped_policy' | 'error'
  externalRef?: string
  details?: Record<string, unknown>
}

export interface RemediationAdapter {
  supportsAction(actionKey: string): boolean
  execute(
    actionKey: string,
    payload: AdapterExecutePayload,
    idempotencyKey: string
  ): Promise<AdapterExecuteResult>
}

const registry = new Map<string, RemediationAdapter>()

export function registerAdapter(systemName: string, adapter: RemediationAdapter): void {
  registry.set(systemName.toLowerCase(), adapter)
}

export function getAdapter(systemName: string): RemediationAdapter | undefined {
  return registry.get(systemName.toLowerCase())
}
