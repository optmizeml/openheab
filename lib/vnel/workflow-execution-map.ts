/**
 * VNEL — Workflow Execution Map
 * 
 * Maps workflow_name + intended_action -> adapter actions (by system).
 */

import type { WorkflowExecutionMap, ConnectorSystemName, CanonicalAdapterAction } from '@/lib/execution-connectors/types'

/**
 * Get adapter actions for workflow and intended action.
 */
export function getAdapterActionsForWorkflow(
  workflowName: string,
  externalSystem: string,
  intendedAction: string
): Array<{
  systemName: ConnectorSystemName
  action: CanonicalAdapterAction
  params: Record<string, unknown>
}> {
  // Map workflow patterns to adapter actions
  const workflowMap: Record<string, WorkflowExecutionMap> = {
    'vendor/jira-close-ticket': {
      workflowName: 'vendor/jira-close-ticket',
      externalSystem: 'jira',
      intendedAction: 'close_ticket_confirmed',
      adapterActions: [
        {
          systemName: 'jira',
          action: 'transition_issue',
          params: {
            transitionId: '31', // "Done"
          },
        },
        {
          systemName: 'jira',
          action: 'comment',
          params: {
            // Closure block will be added by runner
          },
        },
      ],
    },
    'vendor/zendesk-close-ticket': {
      workflowName: 'vendor/zendesk-close-ticket',
      externalSystem: 'zendesk',
      intendedAction: 'close_ticket_confirmed',
      adapterActions: [
        {
          systemName: 'zendesk',
          action: 'add_internal_note',
          params: {
            // Closure block will be added by runner
          },
        },
        {
          systemName: 'zendesk',
          action: 'close_ticket',
          params: {},
        },
      ],
    },
    'vendor/slack-notification': {
      workflowName: 'vendor/slack-notification',
      externalSystem: 'slack',
      intendedAction: 'post_settlement_reference',
      adapterActions: [
        {
          systemName: 'slack',
          action: 'post_message',
          params: {
            // Closure block will be added by runner
          },
        },
      ],
    },
    'accounting/xero-posting': {
      workflowName: 'accounting/xero-posting',
      externalSystem: 'xero',
      intendedAction: 'attach_reference_note',
      adapterActions: [
        {
          systemName: 'xero',
          action: 'attach_reference_note',
          params: {
            // Closure block will be added by runner
          },
        },
      ],
    },
    'identity/okta-revoke': {
      workflowName: 'identity/okta-revoke',
      externalSystem: 'okta',
      intendedAction: 'revoke_access',
      adapterActions: [
        {
          systemName: 'okta',
          action: 'revoke_access',
          params: {},
        },
      ],
    },
    'identity/okta-grant': {
      workflowName: 'identity/okta-grant',
      externalSystem: 'okta',
      intendedAction: 'grant_access',
      adapterActions: [
        {
          systemName: 'okta',
          action: 'grant_access',
          params: {},
        },
      ],
    },
  }

  const key = `${workflowName}`
  const mapping = workflowMap[key]

  if (!mapping) {
    // Fallback: try to infer from external system and intended action
    return inferAdapterActions(externalSystem, intendedAction)
  }

  return mapping.adapterActions
}

/**
 * Infer adapter actions from external system and intended action (fallback).
 */
function inferAdapterActions(
  externalSystem: string,
  intendedAction: string
): Array<{
  systemName: ConnectorSystemName
  action: CanonicalAdapterAction
  params: Record<string, unknown>
}> {
  const systemName = externalSystem.toLowerCase() as ConnectorSystemName

  switch (intendedAction) {
    case 'close_ticket_confirmed':
      if (systemName === 'jira') {
        return [
          {
            systemName: 'jira',
            action: 'transition_issue',
            params: { transitionId: '31' },
          },
          {
            systemName: 'jira',
            action: 'comment',
            params: {},
          },
        ]
      } else if (systemName === 'zendesk') {
        return [
          {
            systemName: 'zendesk',
            action: 'add_internal_note',
            params: {},
          },
          {
            systemName: 'zendesk',
            action: 'close_ticket',
            params: {},
          },
        ]
      }
      break
    case 'post_settlement_reference':
      if (systemName === 'slack') {
        return [
          {
            systemName: 'slack',
            action: 'post_message',
            params: {},
          },
        ]
      }
      break
  }

  return []
}
