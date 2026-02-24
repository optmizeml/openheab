/**
 * ZERO-TOUCH EXECUTION CONNECTORS — OAuth Handler
 * 
 * Handles OAuth flows for organization-scoped connectors.
 */

import { createClient } from '@/lib/supabase/server'
import { storeConnectorSecret } from './secrets'
import { recordConnectorEvent } from './events'

export interface OAuthConfig {
  clientId: string
  clientSecret: string
  scopes: string[]
  redirectUri: string
  authUrl: string
  tokenUrl: string
}

/**
 * Generate OAuth authorization URL.
 * Exported for use in API routes.
 */
export function generateOAuthUrl(
  config: OAuthConfig,
  organizationId: string,
  state?: string
): string {
  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    response_type: 'code',
    scope: config.scopes.join(' '),
    state: state || `${organizationId}:${Date.now()}`,
  })

  return `${config.authUrl}?${params.toString()}`
}

/**
 * Get OAuth config for system (from environment variables).
 * Exported for use in API routes.
 */
export function getOAuthConfig(systemName: string): OAuthConfig | null {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://app.executeos.com'

  switch (systemName) {
    case 'jira':
      return {
        clientId: process.env.JIRA_CLIENT_ID || '',
        clientSecret: process.env.JIRA_CLIENT_SECRET || '',
        scopes: ['write:jira-work', 'read:jira-work'],
        redirectUri: `${baseUrl}/api/connectors/jira/callback`,
        authUrl: `${process.env.JIRA_BASE_URL || ''}/plugins/servlet/oauth/authorize`,
        tokenUrl: `${process.env.JIRA_BASE_URL || ''}/plugins/servlet/oauth/token`,
      }
    case 'slack':
      return {
        clientId: process.env.SLACK_CLIENT_ID || '',
        clientSecret: process.env.SLACK_CLIENT_SECRET || '',
        scopes: ['chat:write', 'chat:write.public'],
        redirectUri: `${baseUrl}/api/connectors/slack/callback`,
        authUrl: 'https://slack.com/oauth/v2/authorize',
        tokenUrl: 'https://slack.com/api/oauth.v2.access',
      }
    case 'zendesk':
      return {
        clientId: process.env.ZENDESK_CLIENT_ID || '',
        clientSecret: process.env.ZENDESK_CLIENT_SECRET || '',
        scopes: ['read', 'write'],
        redirectUri: `${baseUrl}/api/connectors/zendesk/callback`,
        authUrl: `https://${process.env.ZENDESK_SUBDOMAIN || 'your-subdomain'}.zendesk.com/oauth/authorizations/new`,
        tokenUrl: `https://${process.env.ZENDESK_SUBDOMAIN || 'your-subdomain'}.zendesk.com/oauth/tokens`,
      }
    case 'google':
      return {
        clientId: process.env.GOOGLE_CLIENT_ID || '',
        clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
        scopes: [
          'https://www.googleapis.com/auth/userinfo.email',
          'https://www.googleapis.com/auth/userinfo.profile',
          'https://www.googleapis.com/auth/gmail.modify', // Gmail: read, send, modify labels
        ],
        redirectUri: `${baseUrl}/api/connectors/google/callback`,
        authUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
        tokenUrl: 'https://oauth2.googleapis.com/token',
      }
    case 'microsoft':
      return {
        clientId: process.env.MICROSOFT_CLIENT_ID || '',
        clientSecret: process.env.MICROSOFT_CLIENT_SECRET || '',
        scopes: ['User.Read', 'offline_access'],
        redirectUri: `${baseUrl}/api/connectors/microsoft/callback`,
        authUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
        tokenUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
      }
    case 'okta':
      return {
        clientId: process.env.OKTA_CLIENT_ID || '',
        clientSecret: process.env.OKTA_CLIENT_SECRET || '',
        scopes: ['okta.users.read', 'okta.groups.read'],
        redirectUri: `${baseUrl}/api/connectors/okta/callback`,
        authUrl: `https://${process.env.OKTA_DOMAIN || 'your-domain'}.okta.com/oauth2/v1/authorize`,
        tokenUrl: `https://${process.env.OKTA_DOMAIN || 'your-domain'}.okta.com/oauth2/v1/token`,
      }
    case 'salesforce':
      return {
        clientId: process.env.SALESFORCE_CLIENT_ID || '',
        clientSecret: process.env.SALESFORCE_CLIENT_SECRET || '',
        scopes: ['api', 'refresh_token'],
        redirectUri: `${baseUrl}/api/connectors/salesforce/callback`,
        authUrl: `https://${process.env.SALESFORCE_LOGIN_URL || 'login'}.salesforce.com/services/oauth2/authorize`,
        tokenUrl: `https://${process.env.SALESFORCE_LOGIN_URL || 'login'}.salesforce.com/services/oauth2/token`,
      }
    case 'xero':
      return {
        clientId: process.env.XERO_CLIENT_ID || '',
        clientSecret: process.env.XERO_CLIENT_SECRET || '',
        scopes: ['accounting.transactions', 'accounting.settings'],
        redirectUri: `${baseUrl}/api/connectors/xero/callback`,
        authUrl: 'https://login.xero.com/identity/connect/authorize',
        tokenUrl: 'https://identity.xero.com/connect/token',
      }
    case 'stripe':
      // Stripe OAuth Connect (preferred) or API key (fallback)
      return {
        clientId: process.env.STRIPE_CLIENT_ID || '',
        clientSecret: process.env.STRIPE_CLIENT_SECRET || '',
        scopes: ['read_write'], // Stripe Connect scope
        redirectUri: `${baseUrl}/api/connectors/stripe/callback`,
        authUrl: 'https://connect.stripe.com/oauth/authorize',
        tokenUrl: 'https://connect.stripe.com/oauth/token',
      }
    default:
      return null
  }
}

/**
 * Exchange authorization code for access token.
 * Returns tokens plus optional provider-specific payload for metadata (no secrets).
 */
export async function exchangeOAuthCode(
  config: OAuthConfig,
  code: string,
  systemName?: string
): Promise<{
  accessToken: string
  refreshToken?: string
  expiresIn?: number
  tokenType?: string
  metadata?: Record<string, unknown>
}> {
  const body: Record<string, string> = {
    grant_type: 'authorization_code',
    code,
    redirect_uri: config.redirectUri,
    client_id: config.clientId,
    client_secret: config.clientSecret,
  }
  const response = await fetch(config.tokenUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams(body),
  })

  if (!response.ok) {
    const error = await response.text()
    throw new Error(`OAuth token exchange failed: ${response.status} ${error}`)
  }

  const data = await response.json()
  const metadata: Record<string, unknown> = {}

  if (systemName === 'slack' && data.team) {
    metadata.slack_team_id = data.team.id
    if (data.authed_user?.id) metadata.slack_authed_user_id = data.authed_user.id
  }
  if (systemName === 'zendesk') {
    const subdomain = process.env.ZENDESK_SUBDOMAIN
    if (subdomain) {
      metadata.zendesk_subdomain = subdomain
      metadata.base_url = `https://${subdomain}.zendesk.com`
    }
  }
  if (systemName === 'salesforce' && data.instance_url) {
    metadata.instance_url = data.instance_url
  }
  if (systemName === 'okta') {
    const issuer = data.issuer as string | undefined
    if (issuer) {
      metadata.base_url = issuer.replace(/\/oauth2.*$/, '')
    } else if (process.env.OKTA_DOMAIN) {
      metadata.base_url = `https://${process.env.OKTA_DOMAIN}.okta.com`
    }
  }
  if (systemName === 'microsoft') {
    const tid = (data as { tenant_id?: string }).tenant_id
    if (tid) metadata.tenant_id = tid
  }

  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresIn: data.expires_in,
    tokenType: data.token_type || 'Bearer',
    metadata: Object.keys(metadata).length ? metadata : undefined,
  }
}

/**
 * Handle OAuth callback and store connection.
 * Exported for use in API routes.
 * State token is already validated by caller.
 */
export async function handleOAuthCallback(
  systemName: string,
  organizationId: string,
  code: string,
  stateToken: string // Used for logging, state already validated
): Promise<string> {
  const supabase = await createClient()

  // Get OAuth config for system (from env or config)
  const config = getOAuthConfig(systemName)
  if (!config) {
    throw new Error(`OAuth config not found for system: ${systemName}`)
  }

  const tokens = await exchangeOAuthCode(config, code, systemName)

  let metadata: Record<string, unknown> = {
    token_type: tokens.tokenType,
    expires_in: tokens.expiresIn,
    ...(tokens.metadata || {}),
  }
  if (systemName === 'jira' && tokens.accessToken) {
    try {
      const res = await fetch('https://api.atlassian.com/oauth/token/accessible-resources', {
        headers: { Authorization: `Bearer ${tokens.accessToken}` },
      })
      if (res.ok) {
        const resources = await res.json()
        const first = resources?.[0]
        if (first) {
          metadata.cloud_id = first.id
          metadata.base_url = first.url
        }
      }
    } catch {
      // optional
    }
  }

  const { data: connection, error } = await supabase
    .from('org_connections')
    .upsert(
      {
        organization_id: organizationId,
        system_name: systemName,
        auth_type: 'oauth',
        status: 'active',
        scopes_json: config.scopes,
        metadata,
        updated_at: new Date().toISOString(),
        last_used_at: new Date().toISOString(),
      },
      {
        onConflict: 'organization_id,system_name',
      }
    )
    .select('id')
    .single()

  if (error || !connection) {
    throw new Error(`Failed to create connection: ${error?.message}`)
  }

  const connectionId = connection.id

  // Store encrypted tokens
  const secretData = JSON.stringify({
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    expiresAt: tokens.expiresIn
      ? new Date(Date.now() + tokens.expiresIn * 1000).toISOString()
      : null,
  })

  await storeConnectorSecret(connectionId, secretData, {
    organizationId,
    systemName: systemName as 'jira' | 'zendesk' | 'slack',
    connectionId,
  })

  await recordConnectorEvent(connectionId, 'oauth_callback', {
    system_name: systemName,
    scopes: config.scopes,
    has_refresh: !!tokens.refreshToken,
  })

  return connectionId
}

