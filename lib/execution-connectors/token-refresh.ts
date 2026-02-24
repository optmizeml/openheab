/**
 * ZERO-TOUCH EXECUTION CONNECTORS — Token Refresh
 * 
 * Handles OAuth token refresh and reauth detection.
 */

import { createClient } from '@/lib/supabase/server'
import { getConnectorSecret, storeConnectorSecret } from './secrets'
import { recordConnectorEvent } from './events'
import { exchangeOAuthCode, getOAuthConfig } from './oauth'

const REFRESH_THRESHOLD_MINUTES = 5

/**
 * Refresh OAuth token if expires within threshold.
 * Returns true if refreshed, false if not needed, throws if refresh failed.
 */
export async function refreshTokenIfNeeded(
  connectionId: string,
  associatedData: {
    organizationId: string
    systemName: string
    connectionId: string
  }
): Promise<{ refreshed: boolean; needsReauth: boolean }> {
  const supabase = await createClient()

  // Get connection
  const { data: connection } = await supabase
    .from('org_connections')
    .select('*')
    .eq('id', connectionId)
    .single()

  if (!connection || connection.status !== 'active') {
    return { refreshed: false, needsReauth: true }
  }

  // Get secrets
  const secretData = await getConnectorSecret(connectionId, associatedData)
  if (!secretData) {
    return { refreshed: false, needsReauth: true }
  }

  const secrets = JSON.parse(secretData)
  const expiresAt = secrets.expiresAt ? new Date(secrets.expiresAt) : null
  const refreshToken = secrets.refreshToken

  // Check if refresh needed
  if (!expiresAt || !refreshToken) {
    return { refreshed: false, needsReauth: false } // No expiry or no refresh token
  }

  const now = new Date()
  const threshold = new Date(now.getTime() + REFRESH_THRESHOLD_MINUTES * 60 * 1000)

  if (expiresAt > threshold) {
    return { refreshed: false, needsReauth: false } // Not expiring soon
  }

  // Attempt refresh
  try {
    const config = getOAuthConfig(connection.system_name)
    if (!config) {
      throw new Error('OAuth config not found')
    }

    const refreshed = await refreshOAuthToken(config, refreshToken)

    // Store new tokens
    const newSecretData = JSON.stringify({
      accessToken: refreshed.accessToken,
      refreshToken: refreshed.refreshToken || refreshToken, // Keep old refresh token if not provided
      expiresAt: refreshed.expiresIn
        ? new Date(Date.now() + refreshed.expiresIn * 1000).toISOString()
        : expiresAt.toISOString(),
    })

    await storeConnectorSecret(connectionId, newSecretData, associatedData)

    // Update last used
    await supabase
      .from('org_connections')
      .update({
        last_used_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', connectionId)

    await recordConnectorEvent(connectionId, 'token_refreshed', {
      systemName: connection.system_name,
    })

    return { refreshed: true, needsReauth: false }
  } catch (error: any) {
    // Refresh failed, mark needs reauth
    await supabase
      .from('org_connections')
      .update({
        status: 'needs_reauth',
        updated_at: new Date().toISOString(),
      })
      .eq('id', connectionId)

    await recordConnectorEvent(connectionId, 'reauth_required', {
      systemName: connection.system_name,
      error: error.message,
    })

    return { refreshed: false, needsReauth: true }
  }
}

/**
 * Refresh OAuth token using refresh token.
 */
async function refreshOAuthToken(
  config: {
    clientId: string
    clientSecret: string
    tokenUrl: string
  },
  refreshToken: string
): Promise<{
  accessToken: string
  refreshToken?: string
  expiresIn?: number
}> {
  const response = await fetch(config.tokenUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
      client_id: config.clientId,
      client_secret: config.clientSecret,
    }),
  })

  if (!response.ok) {
    const error = await response.text()
    throw new Error(`Token refresh failed: ${response.status} ${error}`)
  }

  const data = await response.json()
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token, // May not be returned
    expiresIn: data.expires_in,
  }
}
