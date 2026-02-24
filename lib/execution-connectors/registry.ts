/**
 * ZERO-TOUCH EXECUTION CONNECTORS — Registry
 * 
 * Central registry for execution connectors.
 */

import { createClient } from '@/lib/supabase/server'
import type {
  ExecutionConnector,
  ConnectorSystemName,
  OrgConnection,
  ConnectorClient,
} from './types'
import { getConnectorSecret } from './secrets'
import { generateOAuthUrl } from './oauth'
import { JiraExecutionAdapter } from './adapters/jira'
import { ZendeskExecutionAdapter } from './adapters/zendesk'
import { SlackExecutionAdapter } from './adapters/slack'

/**
 * Get active connection for organization and system.
 */
export async function getActiveConnection(
  organizationId: string,
  systemName: ConnectorSystemName
): Promise<OrgConnection | null> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('org_connections')
    .select('*')
    .eq('organization_id', organizationId)
    .eq('system_name', systemName)
    .eq('status', 'active')
    .single()

  if (!data) {
    return null
  }

  return {
    id: data.id,
    organizationId: data.organization_id,
    systemName: data.system_name as ConnectorSystemName,
    authType: data.auth_type as any,
    status: data.status as any,
    scopes: (data.scopes_json as string[]) || [],
    metadata: (data.metadata as Record<string, unknown>) || {},
    createdAt: data.created_at,
    updatedAt: data.updated_at,
    lastUsedAt: data.last_used_at || undefined,
  }
}

/**
 * Get connector client for connection.
 */
export async function getConnectorClient(
  connectionId: string
): Promise<ConnectorClient | null> {
  const supabase = await createClient()
  const { data: connection } = await supabase
    .from('org_connections')
    .select('*')
    .eq('id', connectionId)
    .single()

  if (!connection || connection.status !== 'active') {
    return null
  }

  const systemName = connection.system_name as ConnectorSystemName

  // Get encrypted secrets
  const associatedData = {
    organizationId: connection.organization_id,
    systemName,
    connectionId,
  }

  // Refresh token if needed
  const { refreshTokenIfNeeded } = await import('./token-refresh')
  await refreshTokenIfNeeded(connectionId, associatedData)

  const secretData = await getConnectorSecret(connectionId, associatedData)

  if (!secretData) {
    return null
  }

  const secrets = JSON.parse(secretData)

  // Return appropriate adapter client
  switch (systemName) {
    case 'jira':
      return new JiraExecutionAdapter(connectionId, secrets.accessToken, connection.metadata as any)
    case 'zendesk':
      return new ZendeskExecutionAdapter(connectionId, secrets.accessToken, connection.metadata as any)
    case 'slack':
      return new SlackExecutionAdapter(connectionId, secrets.accessToken, connection.metadata as any)
    case 'google': {
      const { GoogleExecutionAdapter } = await import('./adapters/google')
      return new GoogleExecutionAdapter(connectionId, secrets.accessToken, connection.metadata as any)
    }
    case 'microsoft': {
      const { MicrosoftExecutionAdapter } = await import('./adapters/microsoft')
      return new MicrosoftExecutionAdapter(connectionId, secrets.accessToken, connection.metadata as any)
    }
    case 'okta': {
      const { OktaExecutionAdapter } = await import('./adapters/okta')
      return new OktaExecutionAdapter(connectionId, secrets.accessToken || secrets.apiToken, connection.metadata as any)
    }
    case 'xero': {
      const { XeroExecutionAdapter } = await import('./adapters/xero')
      return new XeroExecutionAdapter(connectionId, secrets.accessToken, connection.metadata as any)
    }
    case 'stripe': {
      const { StripeExecutionAdapter } = await import('./adapters/stripe')
      return new StripeExecutionAdapter(connectionId, secrets.apiKey || secrets.secretKey, connection.metadata as any)
    }
    case 'salesforce': {
      const { SalesforceExecutionAdapter } = await import('./adapters/salesforce')
      return new SalesforceExecutionAdapter(connectionId, secrets.accessToken, connection.metadata as any)
    }
    default:
      return null
  }
}

/**
 * Generate connect URL for OAuth connector.
 */
export function getConnectUrl(
  systemName: ConnectorSystemName,
  organizationId: string
): string {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://app.executeos.com'

  switch (systemName) {
    case 'jira':
      return `${baseUrl}/api/connectors/jira/start?org=${organizationId}`
    case 'zendesk':
      return `${baseUrl}/api/connectors/zendesk/start?org=${organizationId}`
    case 'slack':
      return `${baseUrl}/api/connectors/slack/start?org=${organizationId}`
    case 'google':
      return `${baseUrl}/api/connectors/google/start?org=${organizationId}`
    case 'microsoft':
      return `${baseUrl}/api/connectors/microsoft/start?org=${organizationId}`
    case 'xero':
      return `${baseUrl}/api/connectors/xero/start?org=${organizationId}`
    case 'stripe':
      return `${baseUrl}/api/connectors/stripe/start?org=${organizationId}`
    case 'okta':
      return `${baseUrl}/api/connectors/okta/start?org=${organizationId}`
    case 'salesforce':
      return `${baseUrl}/api/connectors/salesforce/start?org=${organizationId}`
    default:
      throw new Error(`Connect URL not implemented for system: ${systemName}`)
  }
}
