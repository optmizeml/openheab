/**
 * DEFAULT DESTINATION RESOLUTION — Provider-specific fallback logic
 * 
 * Resolves safe, deterministic default destinations for default publications
 * when explicit default_destination_ref is not configured.
 */

import { createClient } from '@/lib/supabase/server'
import { getConnectorSecret } from '@/lib/execution-connectors/secrets'

export type DefaultDestinationResult =
  | { ok: true; ref: string; reason?: string }
  | { ok: false; reason: string }

export interface ResolveDefaultDestinationParams {
  provider: 'slack' | 'jira' | 'zendesk' | 'salesforce' | 'microsoft'
  connection: {
    id: string
    organizationId: string
    metadata: Record<string, unknown>
  }
  guardianMode: 'normal' | 'degraded' | 'unsafe' | 'halted'
  subjectBinding?: {
    connectionId: string
    providerHint: string | null
  } | null
}

/**
 * Resolve default destination for provider.
 * 
 * Rules:
 * - Slack: default_destination_ref -> #executionos -> DM installer -> fail
 * - Jira: default_destination_ref -> most recent issue (24h) -> fail
 * - Zendesk: default_destination_ref -> fail (requires explicit)
 */
export async function resolveDefaultDestination(
  params: ResolveDefaultDestinationParams
): Promise<DefaultDestinationResult> {
  const { provider, connection, guardianMode } = params

  // Never resolve during unsafe/halted
  if (guardianMode === 'unsafe' || guardianMode === 'halted') {
    return { ok: false, reason: 'guardian_blocked' }
  }

  // Check explicit default_destination_ref first
  const explicitRef = connection.metadata.default_destination_ref as string | undefined
  if (explicitRef) {
    return { ok: true, ref: explicitRef, reason: 'explicit' }
  }

  // Provider-specific fallback logic
  switch (provider) {
    case 'slack':
      return await resolveSlackDestination(connection, guardianMode)
    case 'jira':
      return await resolveJiraDestination(connection, guardianMode)
    case 'zendesk':
      return { ok: false, reason: 'missing_destination' }
    case 'salesforce':
      return await resolveSalesforceDestination(connection, guardianMode, params.subjectBinding ?? null)
    case 'microsoft':
      return await resolveMicrosoftDestination(connection, guardianMode)
    default:
      return { ok: false, reason: 'unsupported_provider' }
  }
}

/**
 * Resolve Slack destination: #executionos -> DM installer -> fail
 */
async function resolveSlackDestination(
  connection: { id: string; organizationId: string; metadata: Record<string, unknown> },
  guardianMode: string
): Promise<DefaultDestinationResult> {
  // Check cached destination in metadata
  const cachedRef = connection.metadata.cached_default_destination_ref as string | undefined
  const cacheExpiry = connection.metadata.cached_default_destination_expires_at as string | undefined
  if (cachedRef && cacheExpiry && new Date(cacheExpiry) > new Date()) {
    return { ok: true, ref: cachedRef, reason: 'cached' }
  }

  // Skip discovery during degraded (rate limiting)
  if (guardianMode === 'degraded') {
    return { ok: false, reason: 'degraded_mode' }
  }

  try {
    // Load Slack token
    const secretData = await getConnectorSecret(connection.id, {
      organizationId: connection.organizationId,
      systemName: 'slack',
      connectionId: connection.id,
    })
    if (!secretData) {
      return { ok: false, reason: 'no_credentials' }
    }
    const secrets = JSON.parse(secretData)
    const accessToken = secrets.accessToken
    if (!accessToken) {
      return { ok: false, reason: 'no_credentials' }
    }

    // Use Slack Web API
    const { WebClient } = await import('@slack/web-api')
    const client = new WebClient(accessToken)

    // Try #executionos channel first
    try {
      const channelsResult = await client.conversations.list({
        types: 'public_channel,private_channel',
        limit: 1000,
      })
      if (channelsResult.ok && channelsResult.channels) {
        const executionosChannel = channelsResult.channels.find(
          (ch: any) => ch.name === 'executionos' || ch.name === 'execution-os'
        )
        const channelId = executionosChannel?.id
        if (channelId) {
          // Cache for 7 days
          const supabase = await createClient()
          await supabase
            .from('org_connections')
            .update({
              metadata: {
                ...connection.metadata,
                cached_default_destination_ref: channelId,
                cached_default_destination_expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
              },
            })
            .eq('id', connection.id)
          return { ok: true, ref: channelId, reason: 'executionos_channel' }
        }
      }
    } catch (error) {
      console.warn('[PPE] Slack channel discovery failed:', error)
    }

    // Fallback to DM installer (authed_user.id from metadata)
    const authedUser = connection.metadata.authed_user as { id?: string } | undefined
    const authedUserId = authedUser?.id
    if (authedUserId) {
      // Open DM conversation
      try {
        const dmResult = await client.conversations.open({
          users: authedUserId,
        })
        if (dmResult.ok && dmResult.channel?.id) {
          // Cache for 7 days
          const supabase = await createClient()
          await supabase
            .from('org_connections')
            .update({
              metadata: {
                ...connection.metadata,
                cached_default_destination_ref: dmResult.channel.id,
                cached_default_destination_expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
              },
            })
            .eq('id', connection.id)
          return { ok: true, ref: dmResult.channel.id, reason: 'dm_installer' }
        }
      } catch (error) {
        console.warn('[PPE] Slack DM discovery failed:', error)
      }
    }

    return { ok: false, reason: 'missing_destination' }
  } catch (error: unknown) {
    const errMsg = error instanceof Error ? error.message : 'unknown_error'
    console.warn('[PPE] Slack destination resolution failed:', errMsg)
    return { ok: false, reason: `resolution_error: ${errMsg}` }
  }
}

/**
 * Resolve Jira destination: most recent issue (24h) -> fail
 */
async function resolveJiraDestination(
  connection: { id: string; organizationId: string; metadata: Record<string, unknown> },
  guardianMode: string
): Promise<DefaultDestinationResult> {
  // Check cached destination
  const cachedRef = connection.metadata.cached_default_destination_ref as string | undefined
  const cacheExpiry = connection.metadata.cached_default_destination_expires_at as string | undefined
  if (cachedRef && cacheExpiry && new Date(cacheExpiry) > new Date()) {
    return { ok: true, ref: cachedRef, reason: 'cached' }
  }

  // Skip discovery during degraded (rate limiting)
  if (guardianMode === 'degraded') {
    return { ok: false, reason: 'degraded_mode' }
  }

  try {
    // Load Jira token
    const secretData = await getConnectorSecret(connection.id, {
      organizationId: connection.organizationId,
      systemName: 'jira',
      connectionId: connection.id,
    })
    if (!secretData) {
      return { ok: false, reason: 'no_credentials' }
    }
    const secrets = JSON.parse(secretData)
    const accessToken = secrets.accessToken
    const baseUrl = connection.metadata.base_url as string | undefined
    if (!accessToken || !baseUrl) {
      return { ok: false, reason: 'no_credentials' }
    }

    // Get project key from metadata (fallback to first project if available)
    const projectKey = (connection.metadata.project_key as string) || 
                       (connection.metadata.cloud_id as string)?.split('-')[0] || 
                       null
    if (!projectKey) {
      return { ok: false, reason: 'missing_destination' }
    }

    // Search for most recently updated issue in last 24h (read-only JQL)
    const jql = `project = ${projectKey} AND updated >= -24h ORDER BY updated DESC`
    const searchUrl = `${baseUrl}/rest/api/3/search?jql=${encodeURIComponent(jql)}&maxResults=1`
    
    const response = await fetch(searchUrl, {
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Accept': 'application/json',
      },
    })

    if (!response.ok) {
      const errorText = await response.text()
      console.warn('[PPE] Jira search failed:', response.status, errorText)
      return { ok: false, reason: `jira_search_failed: ${response.status}` }
    }

    const result = await response.json()
    if (result.issues && result.issues.length > 0) {
      const issueKey = result.issues[0].key
      // Cache for 7 days
      const supabase = await createClient()
      await supabase
        .from('org_connections')
        .update({
          metadata: {
            ...connection.metadata,
            cached_default_destination_ref: issueKey,
            cached_default_destination_expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
          },
        })
        .eq('id', connection.id)
      return { ok: true, ref: issueKey, reason: 'recent_issue' }
    }

    return { ok: false, reason: 'missing_destination' }
  } catch (error: unknown) {
    const errMsg = error instanceof Error ? error.message : 'unknown_error'
    console.warn('[PPE] Jira destination resolution failed:', errMsg)
    return { ok: false, reason: `resolution_error: ${errMsg}` }
  }
}

/**
 * Resolve Salesforce destination. Requires explicit default_destination_ref (handled above).
 */
async function resolveSalesforceDestination(
  _connection: { id: string; organizationId: string; metadata: Record<string, unknown> },
  _guardianMode: string,
  _subjectBinding: { connectionId: string; providerHint: string | null } | null
): Promise<DefaultDestinationResult> {
  return { ok: false, reason: 'missing_destination' }
}

/**
 * Resolve Microsoft destination. Requires explicit default_destination_ref (handled above).
 */
async function resolveMicrosoftDestination(
  _connection: { id: string; organizationId: string; metadata: Record<string, unknown> },
  _guardianMode: string
): Promise<DefaultDestinationResult> {
  return { ok: false, reason: 'missing_destination' }
}
