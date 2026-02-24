/**
 * PHASE 6: Connector Framework & Reliability
 * 
 * Token Management
 * 
 * Handles token rotation, refresh failures, and revoked scope detection.
 */

import { createClient } from '@/lib/supabase/server'
import { ConnectorErrorCode } from './connector-health'

export interface TokenInfo {
  accessToken: string
  refreshToken?: string
  expiresAt?: string
  scopes: string[]
  tokenType: string
}

export interface TokenRefreshResult {
  success: boolean
  newToken?: TokenInfo
  error?: string
  errorCode?: ConnectorErrorCode
  requiresReauth?: boolean
}

/** Map connector id to oauth_connections.provider (table has no connector_id). */
export function connectorIdToProvider(connectorId: string): string {
  return connectorId === 'google' ? 'google' : connectorId
}

/**
 * Refresh OAuth token for a connector
 */
export async function refreshOAuthToken(
  userId: string,
  connectorId: string,
  provider: string
): Promise<TokenRefreshResult> {
  try {
    const supabase = await createClient()
    const resolvedProvider = provider || connectorIdToProvider(connectorId)

    // Get current token (oauth_connections keyed by user_id + provider)
    const { data: connection, error: fetchError } = await supabase
      .from('oauth_connections')
      .select('*')
      .eq('user_id', userId)
      .eq('provider', resolvedProvider)
      .maybeSingle()

    if (fetchError || !connection) {
      return {
        success: false,
        error: 'Connection not found',
        errorCode: ConnectorErrorCode.INVALID_CREDENTIALS,
        requiresReauth: true,
      }
    }

    if (!connection.refresh_token) {
      return {
        success: false,
        error: 'No refresh token available',
        errorCode: ConnectorErrorCode.TOKEN_REVOKED,
        requiresReauth: true,
      }
    }

    // Refresh token based on provider
    const refreshResult = await refreshTokenByProvider(resolvedProvider, connection.refresh_token)

    if (!refreshResult.success) {
      // Check if token was revoked
      if (refreshResult.errorCode === ConnectorErrorCode.TOKEN_REVOKED) {
        // Invalidate so next attempt requires reauth (table has no status column)
        await supabase
          .from('oauth_connections')
          .update({ refresh_token: null, updated_at: new Date().toISOString() })
          .eq('id', connection.id)

        return {
          success: false,
          error: 'Token revoked, reauthorization required',
          errorCode: ConnectorErrorCode.TOKEN_REVOKED,
          requiresReauth: true,
        }
      }

      return refreshResult
    }

    // Update token in database
    const { error: updateError } = await supabase
      .from('oauth_connections')
      .update({
        access_token: refreshResult.newToken!.accessToken,
        refresh_token: refreshResult.newToken!.refreshToken || connection.refresh_token,
        token_expires_at: refreshResult.newToken!.expiresAt ?? null,
        scopes: refreshResult.newToken!.scopes?.length ? refreshResult.newToken!.scopes : connection.scopes,
        updated_at: new Date().toISOString(),
      })
      .eq('id', connection.id)

    if (updateError) {
      return {
        success: false,
        error: 'Failed to update token',
        errorCode: ConnectorErrorCode.UNKNOWN,
      }
    }

    return refreshResult
  } catch (error: any) {
    return {
      success: false,
      error: error.message || 'Token refresh failed',
      errorCode: ConnectorErrorCode.UNKNOWN,
    }
  }
}

/**
 * Refresh token by provider (provider-specific implementation)
 */
async function refreshTokenByProvider(
  provider: string,
  refreshToken: string
): Promise<TokenRefreshResult> {
  // This would be implemented per provider
  // For now, return a placeholder

  switch (provider) {
    case 'google':
      return await refreshGoogleToken(refreshToken)
    case 'slack':
      return await refreshSlackToken(refreshToken)
    case 'notion':
      return await refreshNotionToken(refreshToken)
    default:
      return {
        success: false,
        error: `Token refresh not implemented for provider: ${provider}`,
        errorCode: ConnectorErrorCode.UNKNOWN,
      }
  }
}

/**
 * Refresh Google OAuth token
 */
async function refreshGoogleToken(refreshToken: string): Promise<TokenRefreshResult> {
  try {
    const clientId = process.env.GOOGLE_CLIENT_ID
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET

    if (!clientId || !clientSecret) {
      return {
        success: false,
        error: 'Google OAuth credentials not configured',
        errorCode: ConnectorErrorCode.INVALID_CREDENTIALS,
      }
    }

    const response = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: refreshToken,
        grant_type: 'refresh_token',
      }),
    })

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}))
      
      // Check if token was revoked
      if (response.status === 400 && errorData.error === 'invalid_grant') {
        return {
          success: false,
          error: 'Token revoked',
          errorCode: ConnectorErrorCode.TOKEN_REVOKED,
          requiresReauth: true,
        }
      }

      return {
        success: false,
        error: `Token refresh failed: ${errorData.error || response.statusText}`,
        errorCode: ConnectorErrorCode.TOKEN_EXPIRED,
      }
    }

    const data = await response.json()

    return {
      success: true,
      newToken: {
        accessToken: data.access_token,
        refreshToken: data.refresh_token || refreshToken,
        expiresAt: data.expires_in
          ? new Date(Date.now() + data.expires_in * 1000).toISOString()
          : undefined,
        scopes: data.scope?.split(' ') || [],
        tokenType: data.token_type || 'Bearer',
      },
    }
  } catch (error: any) {
    return {
      success: false,
      error: error.message || 'Google token refresh failed',
      errorCode: ConnectorErrorCode.NETWORK_ERROR,
    }
  }
}

/**
 * Refresh Slack OAuth token
 */
async function refreshSlackToken(refreshToken: string): Promise<TokenRefreshResult> {
  try {
    const clientId = process.env.SLACK_CLIENT_ID
    const clientSecret = process.env.SLACK_CLIENT_SECRET

    if (!clientId || !clientSecret) {
      return {
        success: false,
        error: 'Slack OAuth credentials not configured',
        errorCode: ConnectorErrorCode.INVALID_CREDENTIALS,
      }
    }

    const response = await fetch('https://slack.com/api/oauth.v2.access', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: refreshToken,
        grant_type: 'refresh_token',
      }),
    })

    if (!response.ok) {
      return {
        success: false,
        error: 'Slack token refresh failed',
        errorCode: ConnectorErrorCode.TOKEN_EXPIRED,
      }
    }

    const data = await response.json()

    if (!data.ok) {
      if (data.error === 'invalid_grant') {
        return {
          success: false,
          error: 'Token revoked',
          errorCode: ConnectorErrorCode.TOKEN_REVOKED,
          requiresReauth: true,
        }
      }

      return {
        success: false,
        error: data.error || 'Token refresh failed',
        errorCode: ConnectorErrorCode.UNKNOWN,
      }
    }

    return {
      success: true,
      newToken: {
        accessToken: data.access_token,
        refreshToken: data.refresh_token || refreshToken,
        expiresAt: data.expires_in
          ? new Date(Date.now() + data.expires_in * 1000).toISOString()
          : undefined,
        scopes: data.scope?.split(',') || [],
        tokenType: 'Bearer',
      },
    }
  } catch (error: any) {
    return {
      success: false,
      error: error.message || 'Slack token refresh failed',
      errorCode: ConnectorErrorCode.NETWORK_ERROR,
    }
  }
}

/**
 * Refresh Notion OAuth token
 */
async function refreshNotionToken(refreshToken: string): Promise<TokenRefreshResult> {
  // Notion uses integration tokens, not OAuth refresh tokens
  // This would need to be handled differently
  return {
    success: false,
    error: 'Notion uses integration tokens, refresh not applicable',
    errorCode: ConnectorErrorCode.UNKNOWN,
  }
}

/**
 * Check if token is expired or about to expire
 */
export function isTokenExpired(expiresAt?: string, bufferMinutes: number = 5): boolean {
  if (!expiresAt) {
    return false // No expiration set
  }

  const expirationTime = new Date(expiresAt).getTime()
  const bufferTime = bufferMinutes * 60 * 1000
  const now = Date.now()

  return now >= expirationTime - bufferTime
}

/**
 * Check if required scopes are present
 */
export function hasRequiredScopes(
  currentScopes: string[],
  requiredScopes: string[]
): boolean {
  return requiredScopes.every(scope => currentScopes.includes(scope))
}

/**
 * Detect revoked scopes
 */
export async function detectRevokedScopes(
  userId: string,
  connectorId: string,
  provider: string,
  requiredScopes: string[]
): Promise<{ revoked: boolean; missingScopes: string[] }> {
  try {
    const supabase = await createClient()
    const resolvedProvider = provider || connectorIdToProvider(connectorId)
    const { data: connection } = await supabase
      .from('oauth_connections')
      .select('scopes')
      .eq('user_id', userId)
      .eq('provider', resolvedProvider)
      .maybeSingle()

    if (!connection) {
      return { revoked: true, missingScopes: requiredScopes }
    }

    const currentScopes = connection.scopes || []
    const missingScopes = requiredScopes.filter(scope => !currentScopes.includes(scope))

    return {
      revoked: missingScopes.length > 0,
      missingScopes,
    }
  } catch (error) {
    console.warn('Failed to detect revoked scopes:', error)
    return { revoked: false, missingScopes: [] }
  }
}
