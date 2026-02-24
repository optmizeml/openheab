/**
 * PHASE 6: Connector Framework & Reliability
 * 
 * Multi-Account Support
 * 
 * Enables users to connect multiple accounts per connector (e.g., multiple Gmail accounts).
 */

import { createClient } from '@/lib/supabase/server'
import { Connector } from './types'

export interface ConnectorAccount {
  id: string
  userId: string
  connectorId: string
  accountName: string
  accountEmail?: string
  accountId?: string // External account ID
  isDefault: boolean
  status: 'connected' | 'disconnected' | 'error' | 'expired'
  metadata?: Record<string, any>
  createdAt: string
  updatedAt: string
}

/**
 * Add a new account for a connector
 */
export async function addConnectorAccount(
  userId: string,
  connectorId: string,
  accountName: string,
  accountEmail?: string,
  accountId?: string,
  metadata?: Record<string, any>
): Promise<{ success: boolean; accountId?: string; error?: string }> {
  try {
    const supabase = await createClient()

    // Check if this is the first account (make it default)
    const { data: existingAccounts } = await supabase
      .from('connector_accounts')
      .select('id')
      .eq('user_id', userId)
      .eq('connector_id', connectorId)

    const isDefault = !existingAccounts || existingAccounts.length === 0

    // Insert new account
    const { data, error } = await supabase
      .from('connector_accounts')
      .insert({
        user_id: userId,
        connector_id: connectorId,
        account_name: accountName,
        account_email: accountEmail,
        account_id: accountId,
        is_default: isDefault,
        status: 'connected',
        metadata: metadata || {},
      })
      .select('id')
      .single()

    if (error || !data) {
      return { success: false, error: error?.message || 'Failed to add account' }
    }

    return { success: true, accountId: data.id }
  } catch (error: any) {
    return { success: false, error: error.message || 'Failed to add account' }
  }
}

/**
 * Get all accounts for a connector
 */
export async function getConnectorAccounts(
  userId: string,
  connectorId: string
): Promise<ConnectorAccount[]> {
  try {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from('connector_accounts')
      .select('*')
      .eq('user_id', userId)
      .eq('connector_id', connectorId)
      .order('is_default', { ascending: false })
      .order('created_at', { ascending: false })

    if (error || !data) {
      return []
    }

    return data.map(account => ({
      id: account.id,
      userId: account.user_id,
      connectorId: account.connector_id,
      accountName: account.account_name,
      accountEmail: account.account_email,
      accountId: account.account_id,
      isDefault: account.is_default,
      status: account.status,
      metadata: account.metadata,
      createdAt: account.created_at,
      updatedAt: account.updated_at,
    }))
  } catch (error) {
    console.warn('Failed to get connector accounts:', error)
    return []
  }
}

/**
 * Get default account for a connector
 */
export async function getDefaultAccount(
  userId: string,
  connectorId: string
): Promise<ConnectorAccount | null> {
  try {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from('connector_accounts')
      .select('*')
      .eq('user_id', userId)
      .eq('connector_id', connectorId)
      .eq('is_default', true)
      .eq('status', 'connected')
      .single()

    if (error || !data) {
      return null
    }

    return {
      id: data.id,
      userId: data.user_id,
      connectorId: data.connector_id,
      accountName: data.account_name,
      accountEmail: data.account_email,
      accountId: data.account_id,
      isDefault: data.is_default,
      status: data.status,
      metadata: data.metadata,
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    }
  } catch (error) {
    console.warn('Failed to get default account:', error)
    return null
  }
}

/**
 * Set default account
 */
export async function setDefaultAccount(
  userId: string,
  connectorId: string,
  accountId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const supabase = await createClient()

    // Start transaction: unset all defaults, then set new default
    const { error: unsetError } = await supabase
      .from('connector_accounts')
      .update({ is_default: false })
      .eq('user_id', userId)
      .eq('connector_id', connectorId)

    if (unsetError) {
      return { success: false, error: unsetError.message }
    }

    const { error: setError } = await supabase
      .from('connector_accounts')
      .update({ is_default: true })
      .eq('id', accountId)
      .eq('user_id', userId)

    if (setError) {
      return { success: false, error: setError.message }
    }

    return { success: true }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}

/**
 * Remove an account
 */
export async function removeConnectorAccount(
  userId: string,
  accountId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const supabase = await createClient()

    // Check if this is the default account
    const { data: account } = await supabase
      .from('connector_accounts')
      .select('is_default, connector_id')
      .eq('id', accountId)
      .eq('user_id', userId)
      .single()

    if (!account) {
      return { success: false, error: 'Account not found' }
    }

    // Delete account
    const { error } = await supabase
      .from('connector_accounts')
      .delete()
      .eq('id', accountId)
      .eq('user_id', userId)

    if (error) {
      return { success: false, error: error.message }
    }

    // If default was deleted, set another account as default
    if (account.is_default) {
      const { data: otherAccounts } = await supabase
        .from('connector_accounts')
        .select('id')
        .eq('user_id', userId)
        .eq('connector_id', account.connector_id)
        .limit(1)

      if (otherAccounts && otherAccounts.length > 0) {
        await supabase
          .from('connector_accounts')
          .update({ is_default: true })
          .eq('id', otherAccounts[0].id)
      }
    }

    return { success: true }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}

/**
 * Get account for connector action (with fallback to default)
 */
export async function getAccountForAction(
  userId: string,
  connectorId: string,
  accountId?: string
): Promise<ConnectorAccount | null> {
  if (accountId) {
    // Get specific account
    try {
      const supabase = await createClient()
      const { data } = await supabase
        .from('connector_accounts')
        .select('*')
        .eq('id', accountId)
        .eq('user_id', userId)
        .eq('connector_id', connectorId)
        .single()

      if (data) {
        return {
          id: data.id,
          userId: data.user_id,
          connectorId: data.connector_id,
          accountName: data.account_name,
          accountEmail: data.account_email,
          accountId: data.account_id,
          isDefault: data.is_default,
          status: data.status,
          metadata: data.metadata,
          createdAt: data.created_at,
          updatedAt: data.updated_at,
        }
      }
    } catch (error) {
      console.warn('Failed to get specific account:', error)
    }
  }

  // Fallback to default account
  return await getDefaultAccount(userId, connectorId)
}
