/**
 * Action Map
 * 
 * Standardizes common tasks across systems (CRM, PM, Social)
 * Routes to native connector if available, else browser connector
 */

import { connectorRegistry } from '@/lib/connectors'
import { Connector } from '@/lib/connectors/types'

export type ActionCategory = 'crm' | 'pm' | 'social'

export interface ActionMapping {
  category: ActionCategory
  action: string
  description: string
  nativeConnectors: string[] // Connector IDs that support this natively
  browserFallback: boolean // Can use browser if no native connector
  inputSchema: any
  outputSchema: any
  riskLevel: 'low' | 'medium' | 'high'
  requiresApproval: boolean
}

// CRM Actions
export const crmActions: ActionMapping[] = [
  {
    category: 'crm',
    action: 'create_contact',
    description: 'Create a new contact',
    nativeConnectors: ['hubspot', 'pipedrive', 'salesforce'],
    browserFallback: true,
    inputSchema: {
      name: 'string',
      email: 'string',
      company: 'string?',
      phone: 'string?',
      customFields: 'object?',
    },
    outputSchema: {
      contactId: 'string',
      link: 'string?',
    },
    riskLevel: 'low',
    requiresApproval: false,
  },
  {
    category: 'crm',
    action: 'update_contact',
    description: 'Update an existing contact',
    nativeConnectors: ['hubspot', 'pipedrive', 'salesforce'],
    browserFallback: true,
    inputSchema: {
      contactId: 'string',
      updates: 'object',
    },
    outputSchema: {
      success: 'boolean',
      link: 'string?',
    },
    riskLevel: 'low',
    requiresApproval: false,
  },
  {
    category: 'crm',
    action: 'create_deal',
    description: 'Create a new deal/opportunity',
    nativeConnectors: ['hubspot', 'pipedrive', 'salesforce'],
    browserFallback: true,
    inputSchema: {
      name: 'string',
      amount: 'number?',
      stage: 'string?',
      contactId: 'string?',
    },
    outputSchema: {
      dealId: 'string',
      link: 'string?',
    },
    riskLevel: 'medium',
    requiresApproval: true,
  },
  {
    category: 'crm',
    action: 'move_stage',
    description: 'Move deal to new stage',
    nativeConnectors: ['hubspot', 'pipedrive', 'salesforce'],
    browserFallback: true,
    inputSchema: {
      dealId: 'string',
      newStage: 'string',
    },
    outputSchema: {
      success: 'boolean',
    },
    riskLevel: 'medium',
    requiresApproval: true,
  },
  {
    category: 'crm',
    action: 'log_activity',
    description: 'Log activity/note to contact or deal',
    nativeConnectors: ['hubspot', 'pipedrive', 'salesforce'],
    browserFallback: true,
    inputSchema: {
      contactId: 'string?',
      dealId: 'string?',
      activity: 'string',
      type: 'string', // 'note', 'call', 'email', 'meeting'
    },
    outputSchema: {
      activityId: 'string',
    },
    riskLevel: 'low',
    requiresApproval: false,
  },
]

// Project Management Actions
export const pmActions: ActionMapping[] = [
  {
    category: 'pm',
    action: 'create_task',
    description: 'Create a new task',
    nativeConnectors: ['jira', 'asana', 'trello'],
    browserFallback: true,
    inputSchema: {
      title: 'string',
      description: 'string?',
      assignee: 'string?',
      dueDate: 'string?',
      project: 'string?',
    },
    outputSchema: {
      taskId: 'string',
      link: 'string?',
    },
    riskLevel: 'low',
    requiresApproval: false,
  },
  {
    category: 'pm',
    action: 'update_task',
    description: 'Update an existing task',
    nativeConnectors: ['jira', 'asana', 'trello'],
    browserFallback: true,
    inputSchema: {
      taskId: 'string',
      updates: 'object',
    },
    outputSchema: {
      success: 'boolean',
    },
    riskLevel: 'low',
    requiresApproval: false,
  },
  {
    category: 'pm',
    action: 'assign_task',
    description: 'Assign task to user',
    nativeConnectors: ['jira', 'asana', 'trello'],
    browserFallback: true,
    inputSchema: {
      taskId: 'string',
      assignee: 'string',
    },
    outputSchema: {
      success: 'boolean',
    },
    riskLevel: 'low',
    requiresApproval: false,
  },
  {
    category: 'pm',
    action: 'move_status',
    description: 'Move task to new status/column',
    nativeConnectors: ['jira', 'asana', 'trello'],
    browserFallback: true,
    inputSchema: {
      taskId: 'string',
      newStatus: 'string',
    },
    outputSchema: {
      success: 'boolean',
    },
    riskLevel: 'medium',
    requiresApproval: true,
  },
]

// Social Media Actions
export const socialActions: ActionMapping[] = [
  {
    category: 'social',
    action: 'draft_post',
    description: 'Draft a social media post',
    nativeConnectors: [], // No native connectors yet
    browserFallback: true,
    inputSchema: {
      platform: 'string', // 'twitter', 'linkedin', 'instagram', 'facebook'
      content: 'string',
      media: 'string[]?', // URLs
    },
    outputSchema: {
      draftId: 'string?',
      preview: 'string?',
    },
    riskLevel: 'low',
    requiresApproval: false,
  },
  {
    category: 'social',
    action: 'schedule_post',
    description: 'Schedule a post (if API available)',
    nativeConnectors: [], // Would be platform-specific
    browserFallback: false, // Scheduling via browser is complex
    inputSchema: {
      platform: 'string',
      content: 'string',
      scheduledTime: 'string', // ISO datetime
      media: 'string[]?',
    },
    outputSchema: {
      scheduledId: 'string',
    },
    riskLevel: 'medium',
    requiresApproval: true,
  },
  {
    category: 'social',
    action: 'post_now',
    description: 'Post immediately (via browser fallback)',
    nativeConnectors: [],
    browserFallback: true,
    inputSchema: {
      platform: 'string',
      content: 'string',
      media: 'string[]?',
    },
    outputSchema: {
      postId: 'string?',
      link: 'string?',
    },
    riskLevel: 'high',
    requiresApproval: true,
  },
  {
    category: 'social',
    action: 'fetch_metrics',
    description: 'Fetch post metrics (if available)',
    nativeConnectors: [],
    browserFallback: true,
    inputSchema: {
      platform: 'string',
      postId: 'string',
    },
    outputSchema: {
      metrics: 'object',
    },
    riskLevel: 'low',
    requiresApproval: false,
  },
]

export const actionMap: ActionMapping[] = [
  ...crmActions,
  ...pmActions,
  ...socialActions,
]

/**
 * Find action mapping
 */
export function findActionMapping(category: ActionCategory, action: string): ActionMapping | undefined {
  return actionMap.find(m => m.category === category && m.action === action)
}

/**
 * Resolve connector for action
 * Returns native connector if available, else browser connector as fallback
 */
export async function resolveConnectorForAction(
  category: ActionCategory,
  action: string,
  userId: string
): Promise<{ connector: Connector; isFallback: boolean; mapping: ActionMapping }> {
  const mapping = findActionMapping(category, action)
  if (!mapping) {
    throw new Error(`Action ${category}.${action} not found in action map`)
  }

  // Try native connectors first
  for (const connectorId of mapping.nativeConnectors) {
    const connector = connectorRegistry.get(connectorId)
    if (connector) {
      const health = await connector.healthCheck(userId)
      if (health.healthy) {
        return { connector, isFallback: false, mapping }
      }
    }
  }

  // Fallback to browser if allowed
  if (mapping.browserFallback) {
    const browserConnector = connectorRegistry.getBrowserConnector()
    return { connector: browserConnector, isFallback: true, mapping }
  }

  throw new Error(`No connector available for ${category}.${action}`)
}

/**
 * Execute action via connector
 */
export async function executeAction(
  category: ActionCategory,
  action: string,
  payload: any,
  userId: string,
  options?: { requireApproval?: boolean }
): Promise<{ success: boolean; result?: any; proof?: any; isFallback: boolean; error?: string }> {
  const { connector, isFallback, mapping } = await resolveConnectorForAction(category, action, userId)

  // Map action to connector-specific action
  const connectorAction = mapActionToConnector(category, action, mapping)

  const result = await connector.runAction(userId, connectorAction, payload, {
    requireApproval: options?.requireApproval ?? mapping.requiresApproval,
  })

  return {
    ...result,
    isFallback,
  }
}

/**
 * Map standardized action to connector-specific action
 */
function mapActionToConnector(category: ActionCategory, action: string, mapping: ActionMapping): string {
  // For now, return action as-is
  // In production, this would map to connector-specific actions
  // e.g., 'create_contact' -> 'hubspot.create_contact' or 'browser.fill_form'
  return `${category}.${action}`
}
