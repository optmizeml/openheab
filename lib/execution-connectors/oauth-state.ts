/**
 * ZERO-TOUCH EXECUTION CONNECTORS — OAuth State Management
 * 
 * Manages OAuth state with TTL and nonce validation.
 */

import { createClient } from '@/lib/supabase/server'
import { randomBytes } from 'crypto'

export interface OAuthState {
  organizationId: string
  systemName: string
  userId: string
  nonce: string
  redirectUri: string
  createdAt: string
  expiresAt: string
}

const STATE_TTL_MINUTES = 10

/**
 * Create and store OAuth state.
 */
export async function createOAuthState(
  organizationId: string,
  systemName: string,
  userId: string,
  redirectUri: string
): Promise<string> {
  const supabase = await createClient()
  const nonce = randomBytes(16).toString('hex')
  const now = new Date()
  const expiresAt = new Date(now.getTime() + STATE_TTL_MINUTES * 60 * 1000)

  const state: OAuthState = {
    organizationId,
    systemName,
    userId,
    nonce,
    redirectUri,
    createdAt: now.toISOString(),
    expiresAt: expiresAt.toISOString(),
  }

  // Encode state in token
  const stateToken = Buffer.from(JSON.stringify(state)).toString('base64')

  // Store in DB for validation (alternative: use signed cookie)
  await supabase.from('connector_oauth_states').insert({
    state_token: stateToken,
    organization_id: organizationId,
    system_name: systemName,
    user_id: userId,
    expires_at: expiresAt.toISOString(),
    created_at: now.toISOString(),
  })

  return stateToken
}

/**
 * Validate and retrieve OAuth state.
 */
export async function validateOAuthState(
  stateToken: string
): Promise<OAuthState | null> {
  const supabase = await createClient()
  const now = new Date()

  const { data: stateRow } = await supabase
    .from('connector_oauth_states')
    .select('*')
    .eq('state_token', stateToken)
    .gt('expires_at', now.toISOString())
    .single()

  if (!stateRow) {
    return null
  }

  try {
    // Decode state token to get original state
    const decoded = Buffer.from(stateToken, 'base64').toString('utf8')
    const state: OAuthState = JSON.parse(decoded)
    
    // Validate state matches DB record
    if (
      state.organizationId !== stateRow.organization_id ||
      state.systemName !== stateRow.system_name ||
      state.userId !== stateRow.user_id
    ) {
      return null
    }

    // Delete used state (prevent reuse)
    await supabase.from('connector_oauth_states').delete().eq('state_token', stateToken)

    return state
  } catch {
    return null
  }
}
