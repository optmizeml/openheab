/**
 * Centralized OAuth redirect URI computation.
 * Never hardcode localhost in production. Used by all OAuth routes.
 */

export type OAuthProvider = 'google' | 'slack' | 'zoom' | 'salesforce'

/**
 * Resolve public base URL in order:
 * 1) NEXT_PUBLIC_APP_URL (required in prod launch)
 * 2) VERCEL_URL (https://...)
 * 3) null (caller may use request host in dev only)
 */
export function getPublicBaseUrl(requestHost?: string | null): string | null {
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || '').trim().replace(/\/$/, '')
  if (appUrl) return appUrl
  const vercel = (process.env.VERCEL_URL || '').trim()
  if (vercel) return `https://${vercel}`
  if (requestHost && process.env.NODE_ENV !== 'production') {
    const protocol = process.env.VERCEL ? 'https' : 'http'
    return `${protocol}://${requestHost}`
  }
  return null
}

/**
 * Returns `${baseUrl}/api/auth/${provider}/callback`.
 * In production/launch, NEXT_PUBLIC_APP_URL must be set so this is https and non-localhost.
 */
export function getOAuthRedirectUri(provider: OAuthProvider, requestHost?: string | null): string | null {
  const base = getPublicBaseUrl(requestHost)
  if (!base) return null
  const path = provider === 'google' ? 'api/auth/google/callback' : `api/auth/${provider}/callback`
  return `${base}/${path}`
}

/** Map connector id (e.g. gmail, google-calendar, calendar) to OAuth provider for run_waits / resume. */
export function oauthProviderForConnector(connectorId: string | null | undefined): OAuthProvider | null {
  if (!connectorId) return null
  const id = connectorId.toLowerCase()
  if (id === 'gmail' || id === 'google-calendar' || id === 'google' || id === 'calendar') return 'google'
  if (id === 'slack') return 'slack'
  if (id === 'zoom') return 'zoom'
  if (id === 'salesforce') return 'salesforce'
  return null
}
