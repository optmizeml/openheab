/**
 * ZERO-TOUCH EXECUTION CONNECTORS — Types
 * 
 * Organization-scoped connectors for automatic execution after one-time connection.
 * No credential stuffing, no bypassing MFA/CAPTCHA, only official APIs.
 */

export type ConnectorSystemName =
  | 'jira'
  | 'zendesk'
  | 'slack'
  | 'xero'
  | 'okta'
  | 'google'
  | 'microsoft'
  | 'stripe'
  | 'salesforce'
  | 'custom'

export type ConnectorAuthType = 'oauth' | 'api_key' | 'webhook_only'

export type ConnectorStatus = 'active' | 'revoked' | 'needs_reauth' | 'error'

export type ConnectorEventType =
  | 'connected'
  | 'disconnected'
  | 'reauth_required'
  | 'action_executed'
  | 'action_failed'
  | 'token_refreshed'
  | 'error'
  | 'oauth_start'
  | 'oauth_callback'
  | 'token_refresh'
  | 'test_ok'
  | 'test_fail'
  | 'execute_ok'
  | 'execute_fail'
  | 'revoke'

export type AdapterActionOutcome = 'executed' | 'skipped_idempotent' | 'skipped_policy' | 'error'

/**
 * Canonical adapter action (standardized across systems).
 */
export type CanonicalAdapterAction =
  | 'close_ticket'
  | 'comment'
  | 'update_field'
  | 'transition_issue'
  | 'add_internal_note'
  | 'post_message'
  | 'mark_invoice_paid'
  | 'attach_reference_note'
  | 'grant_access'
  | 'revoke_access'
  // Phase 7 breadth
  | 'add_reaction'
  | 'reply_in_thread'
  | 'assign_issue'
  | 'set_priority'
  | 'set_tags'
  | 'set_assignee'
  | 'set_case_owner'
  | 'set_case_status'
  | 'add_user_to_group'
  | 'suspend_user'

/**
 * Organization connection record.
 */
export interface OrgConnection {
  id: string
  organizationId: string
  systemName: ConnectorSystemName
  authType: ConnectorAuthType
  status: ConnectorStatus
  scopes: string[]
  metadata: Record<string, unknown>
  createdAt: string
  updatedAt: string
  lastUsedAt?: string
}

/**
 * Connector client interface (system-specific API client).
 */
export interface ConnectorClient {
  systemName: ConnectorSystemName
  executeAction(
    action: CanonicalAdapterAction,
    params: Record<string, unknown>,
    options?: {
      executionEventId?: string
      receiptHash?: string
      closureBlock?: string
    }
  ): Promise<{
    success: boolean
    externalId?: string
    error?: string
  }>
  healthCheck(): Promise<{ healthy: boolean; error?: string }>
}

/**
 * Connector definition (registry entry).
 */
export interface ExecutionConnector {
  systemName: ConnectorSystemName
  authType: ConnectorAuthType
  scopesRequired: string[]
  actionsSupported: CanonicalAdapterAction[]
  connectUrl(organizationId: string): string
  handleCallback(req: {
    code: string
    state: string
    organizationId: string
  }): Promise<void>
  getClient(connectionId: string): Promise<ConnectorClient>
  revoke(connectionId: string): Promise<void>
}

/**
 * Adapter action execution result.
 */
export interface AdapterActionResult {
  outcome: AdapterActionOutcome
  externalId?: string
  error?: string
  executionEventId?: string
  receiptHash?: string
}

/**
 * Workflow execution mapping.
 */
export interface WorkflowExecutionMap {
  workflowName: string
  externalSystem: string
  intendedAction: string
  adapterActions: Array<{
    systemName: ConnectorSystemName
    action: CanonicalAdapterAction
    params: Record<string, unknown>
  }>
}
