/**
 * Multi-Account Identity Vault
 * 
 * Manages user identities (Work, Personal, Client A, etc.) and their connected accounts.
 * Provides identity selection logic with defaults and thread overrides.
 */

import { createClient } from '@/lib/supabase/server'

export interface Identity {
  id: string
  userId: string
  label: string
  isDefault: boolean
  metadata?: Record<string, any>
  createdAt: string
  updatedAt: string
}

export interface ConnectedAccount {
  id: string
  identityId: string
  provider: string
  accountLabel: string
  externalAccountId: string
  status: 'connected' | 'disconnected' | 'error' | 'expired'
  scopes?: string[]
  lastSyncAt?: string
  errorMessage?: string
  metadata?: Record<string, any>
  createdAt: string
  updatedAt: string
}

export interface AccountToken {
  id: string
  connectedAccountId: string
  encryptedAccessToken: string
  encryptedRefreshToken?: string
  expiresAt?: string
  tokenType?: string
  scope?: string
  createdAt: string
  updatedAt: string
}

/**
 * Get or create default identity for a user
 */
export async function getDefaultIdentity(userId: string): Promise<Identity | null> {
  const supabase = await createClient()

  // Try to get default identity
  const { data: defaultIdentity } = await supabase
    .from('identities')
    .select('*')
    .eq('user_id', userId)
    .eq('is_default', true)
    .single()

  if (defaultIdentity) {
    return mapIdentityFromDb(defaultIdentity)
  }

  // If no default, get first identity
  const { data: firstIdentity } = await supabase
    .from('identities')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: true })
    .limit(1)
    .single()

  if (firstIdentity) {
    // Set as default
    await supabase
      .from('identities')
      .update({ is_default: true })
      .eq('id', firstIdentity.id)

    return mapIdentityFromDb({ ...firstIdentity, is_default: true })
  }

  // Create default identity if none exists
  return await createIdentity(userId, 'Default', { isDefault: true })
}

/**
 * Create a new identity
 */
export async function createIdentity(
  userId: string,
  label: string,
  options?: {
    isDefault?: boolean
    metadata?: Record<string, any>
  }
): Promise<Identity> {
  const supabase = await createClient()

  // If setting as default, unset other defaults
  if (options?.isDefault) {
    await supabase
      .from('identities')
      .update({ is_default: false })
      .eq('user_id', userId)
  }

  const { data: identity, error } = await supabase
    .from('identities')
    .insert({
      user_id: userId,
      label,
      is_default: options?.isDefault || false,
      metadata: options?.metadata || {},
    })
    .select()
    .single()

  if (error) {
    throw new Error(`Failed to create identity: ${error.message}`)
  }

  return mapIdentityFromDb(identity)
}

/**
 * Get all identities for a user
 */
export async function getUserIdentities(userId: string): Promise<Identity[]> {
  const supabase = await createClient()

  const { data: identities, error } = await supabase
    .from('identities')
    .select('*')
    .eq('user_id', userId)
    .order('is_default', { ascending: false })
    .order('created_at', { ascending: true })

  if (error) {
    console.error('[IdentityVault] Error fetching identities:', error)
    return []
  }

  return (identities || []).map(mapIdentityFromDb)
}

/**
 * Get identity by ID
 */
export async function getIdentityById(identityId: string): Promise<Identity | null> {
  const supabase = await createClient()

  const { data: identity, error } = await supabase
    .from('identities')
    .select('*')
    .eq('id', identityId)
    .single()

  if (error || !identity) {
    return null
  }

  return mapIdentityFromDb(identity)
}

/**
 * Set default identity
 */
export async function setDefaultIdentity(userId: string, identityId: string): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient()

  // Unset all defaults for user
  await supabase
    .from('identities')
    .update({ is_default: false })
    .eq('user_id', userId)

  // Set new default
  const { error } = await supabase
    .from('identities')
    .update({ is_default: true })
    .eq('id', identityId)
    .eq('user_id', userId)

  if (error) {
    return { success: false, error: error.message }
  }

  return { success: true }
}

/**
 * Get identity for a thread (with override support)
 */
export async function getThreadIdentity(
  userId: string,
  threadId: string
): Promise<Identity | null> {
  // TODO: Implement thread-level identity overrides
  // For now, return default identity
  return await getDefaultIdentity(userId)
}

/**
 * Set identity override for a thread
 */
export async function setThreadIdentity(
  threadId: string,
  identityId: string
): Promise<{ success: boolean; error?: string }> {
  // TODO: Store thread identity override in conversations/threads table
  // For now, this is a placeholder
  return { success: true }
}

/**
 * Get connected accounts for an identity
 */
export async function getConnectedAccounts(identityId: string): Promise<ConnectedAccount[]> {
  const supabase = await createClient()

  const { data: accounts, error } = await supabase
    .from('connected_accounts')
    .select('*')
    .eq('identity_id', identityId)
    .order('created_at', { ascending: true })

  if (error) {
    console.error('[IdentityVault] Error fetching connected accounts:', error)
    return []
  }

  return (accounts || []).map(mapConnectedAccountFromDb)
}

/**
 * Get connected account by provider for an identity
 */
export async function getConnectedAccountByProvider(
  identityId: string,
  provider: string
): Promise<ConnectedAccount | null> {
  const supabase = await createClient()

  const { data: account, error } = await supabase
    .from('connected_accounts')
    .select('*')
    .eq('identity_id', identityId)
    .eq('provider', provider)
    .eq('status', 'connected')
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle()

  if (error || !account) {
    return null
  }

  return mapConnectedAccountFromDb(account)
}

/**
 * Create or update connected account
 */
export async function upsertConnectedAccount(
  identityId: string,
  provider: string,
  accountLabel: string,
  externalAccountId: string,
  options?: {
    scopes?: string[]
    status?: ConnectedAccount['status']
    metadata?: Record<string, any>
  }
): Promise<ConnectedAccount> {
  const supabase = await createClient()

  const { data: account, error } = await supabase
    .from('connected_accounts')
    .upsert(
      {
        identity_id: identityId,
        provider,
        account_label: accountLabel,
        external_account_id: externalAccountId,
        status: options?.status || 'connected',
        scopes: options?.scopes || [],
        metadata: options?.metadata || {},
      },
      {
        onConflict: 'identity_id,provider,external_account_id',
      }
    )
    .select()
    .single()

  if (error) {
    throw new Error(`Failed to upsert connected account: ${error.message}`)
  }

  return mapConnectedAccountFromDb(account)
}

/**
 * Get account token for a connected account
 */
export async function getAccountToken(connectedAccountId: string): Promise<AccountToken | null> {
  const supabase = await createClient()

  const { data: token, error } = await supabase
    .from('account_tokens')
    .select('*')
    .eq('connected_account_id', connectedAccountId)
    .single()

  if (error || !token) {
    return null
  }

  return mapAccountTokenFromDb(token)
}

/**
 * Store account token (encrypted)
 */
export async function storeAccountToken(
  connectedAccountId: string,
  accessToken: string,
  options?: {
    refreshToken?: string
    expiresAt?: string
    tokenType?: string
    scope?: string
  }
): Promise<AccountToken> {
  const supabase = await createClient()

  // TODO: Encrypt tokens before storing
  // For now, store as-is (should be encrypted in production)
  const encryptedAccessToken = accessToken
  const encryptedRefreshToken = options?.refreshToken

  const { data: token, error } = await supabase
    .from('account_tokens')
    .upsert(
      {
        connected_account_id: connectedAccountId,
        encrypted_access_token: encryptedAccessToken,
        encrypted_refresh_token: encryptedRefreshToken,
        expires_at: options?.expiresAt || null,
        token_type: options?.tokenType || 'Bearer',
        scope: options?.scope || null,
      },
      {
        onConflict: 'connected_account_id',
      }
    )
    .select()
    .single()

  if (error) {
    throw new Error(`Failed to store account token: ${error.message}`)
  }

  return mapAccountTokenFromDb(token)
}

// Helper functions to map database rows to types

function mapIdentityFromDb(row: any): Identity {
  return {
    id: row.id,
    userId: row.user_id,
    label: row.label,
    isDefault: row.is_default,
    metadata: row.metadata || {},
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function mapConnectedAccountFromDb(row: any): ConnectedAccount {
  return {
    id: row.id,
    identityId: row.identity_id,
    provider: row.provider,
    accountLabel: row.account_label,
    externalAccountId: row.external_account_id,
    status: row.status,
    scopes: row.scopes || [],
    lastSyncAt: row.last_sync_at,
    errorMessage: row.error_message,
    metadata: row.metadata || {},
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function mapAccountTokenFromDb(row: any): AccountToken {
  return {
    id: row.id,
    connectedAccountId: row.connected_account_id,
    encryptedAccessToken: row.encrypted_access_token,
    encryptedRefreshToken: row.encrypted_refresh_token,
    expiresAt: row.expires_at,
    tokenType: row.token_type,
    scope: row.scope,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}
