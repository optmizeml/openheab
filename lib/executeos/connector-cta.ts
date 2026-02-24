/**
 * PHASE 5: Connector CTA (No Limits Experience)
 * 
 * When connector missing: don't say "I can't". Say:
 * "I can still do this through the browser operator, or I can prepare everything for you to paste."
 * 
 * Provides one-click connect flow with honest scope explanation
 */

export interface ConnectorCTA {
  connectorId: string
  connectorName: string
  connectorType: 'oauth' | 'api_key' | 'browser'
  requiredFor: string // What task needs this connector
  scope: string[] // What permissions/scopes are needed
  honestExplanation: string // Clear explanation of what will happen
  connectUrl: string // URL to connect
  alternativePath?: {
    method: 'browser' | 'assisted' | 'delegated'
    description: string
    instructions: string[]
  }
}

/**
 * Generate connector CTA when connector is missing
 */
export async function generateConnectorCTA(
  connectorId: string,
  task: string,
  userId?: string
): Promise<ConnectorCTA> {
  const connectorInfo = getConnectorInfo(connectorId)
  
  // Generate honest explanation
  const honestExplanation = generateHonestExplanation(connectorId, task, connectorInfo)
  
  // Generate connect URL
  const connectUrl = generateConnectUrl(connectorId, userId)
  
  // Generate alternative path (always available)
  const alternativePath = generateAlternativePath(connectorId, task)
  
  return {
    connectorId,
    connectorName: connectorInfo.name,
    connectorType: connectorInfo.type,
    requiredFor: task,
    scope: connectorInfo.scopes || [],
    honestExplanation,
    connectUrl,
    alternativePath,
  }
}

/**
 * Get connector information
 */
function getConnectorInfo(connectorId: string): {
  name: string
  type: 'oauth' | 'api_key' | 'browser'
  scopes?: string[]
} {
  const connectorMap: Record<string, { name: string; type: 'oauth' | 'api_key' | 'browser'; scopes?: string[] }> = {
    'gmail': {
      name: 'Gmail',
      type: 'oauth',
      scopes: ['Send emails', 'Read emails', 'Manage drafts'],
    },
    'google-calendar': {
      name: 'Google Calendar',
      type: 'oauth',
      scopes: ['Create events', 'View events', 'Modify events'],
    },
    'microsoft365': {
      name: 'Microsoft 365',
      type: 'oauth',
      scopes: ['Send emails', 'Manage calendar', 'Access files'],
    },
    'slack': {
      name: 'Slack',
      type: 'oauth',
      scopes: ['Send messages', 'Read channels', 'Manage workspace'],
    },
    'zoom': {
      name: 'Zoom',
      type: 'oauth',
      scopes: ['Create meetings', 'Manage meetings'],
    },
    'shopify': {
      name: 'Shopify',
      type: 'oauth',
      scopes: ['Manage products', 'View orders', 'Manage customers'],
    },
    'stripe': {
      name: 'Stripe',
      type: 'api_key',
      scopes: ['Read payments', 'Create products', 'Manage subscriptions'],
    },
    'hubspot': {
      name: 'HubSpot',
      type: 'api_key',
      scopes: ['Manage contacts', 'View deals', 'Create tasks'],
    },
    'salesforce': {
      name: 'Salesforce',
      type: 'oauth',
      scopes: ['Manage leads', 'View opportunities', 'Create accounts'],
    },
    'browser': {
      name: 'Browser Operator',
      type: 'browser',
      scopes: ['Navigate websites', 'Fill forms', 'Click elements'],
    },
  }
  
  return connectorMap[connectorId] || {
    name: connectorId,
    type: 'oauth',
    scopes: [],
  }
}

/**
 * Generate honest explanation of what will happen
 */
function generateHonestExplanation(
  connectorId: string,
  task: string,
  connectorInfo: { name: string; type: string; scopes?: string[] }
): string {
  if (connectorId === 'browser') {
    return `Handling this through the browser operator. Navigating to the website and completing the task step-by-step. You'll see each step and can approve before proceeding.`
  }
  
  const scopeList = connectorInfo.scopes?.length
    ? ` I'll need access to: ${connectorInfo.scopes.slice(0, 3).join(', ')}${connectorInfo.scopes.length > 3 ? ' and more' : ''}.`
    : ''
  
  return `To complete "${task}", connecting to ${connectorInfo.name}.${scopeList} Once connected, executing automatically. Alternatively, handling this through the browser operator, or preparing everything for you to paste.`
}

/**
 * Generate connect URL
 */
function generateConnectUrl(connectorId: string, userId?: string): string {
  if (connectorId === 'browser') {
    return '/settings/connectors?connect=browser'
  }
  
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'
  return `${baseUrl}/api/auth/${connectorId}/connect${userId ? `?userId=${userId}` : ''}`
}

/**
 * Generate alternative path (always available)
 */
function generateAlternativePath(
  connectorId: string,
  task: string
): ConnectorCTA['alternativePath'] {
  // Browser operator is always available
  if (connectorId !== 'browser') {
    return {
      method: 'browser',
      description: 'Handling this through the browser operator',
      instructions: [
        'I\'ll navigate to the website',
        'Complete the task step-by-step',
        'You\'ll see each step and can approve before I proceed',
        'I\'ll capture screenshots as proof',
      ],
    }
  }
  
  // If browser operator is missing, offer assisted path
  return {
    method: 'assisted',
    description: 'Preparing everything for you to paste',
    instructions: [
      'Generating the content you need',
      'Preparing step-by-step instructions',
      'Creating copy-ready packets',
      'Preparing everything for you to paste and submit',
    ],
  }
}

/**
 * Format connector CTA message for user
 */
export function formatConnectorCTAMessage(cta: ConnectorCTA): string {
  let message = `${cta.honestExplanation}\n\n`
  
  if (cta.alternativePath) {
    message += `**Alternative:** ${cta.alternativePath.description}\n`
    message += cta.alternativePath.instructions.map((inst, i) => `${i + 1}. ${inst}`).join('\n')
    message += '\n\n'
  }
  
  message += `Would you like to:\n`
  message += `1. Connect ${cta.connectorName} (one-click)\n`
  if (cta.alternativePath) {
    message += `2. Use ${cta.alternativePath.method === 'browser' ? 'browser operator' : 'assisted steps'} instead\n`
  }
  
  return message
}
