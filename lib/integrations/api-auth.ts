/**
 * PHASE 1: API Key Authentication
 */

import { createClient } from '@/lib/supabase/server'
import crypto from 'crypto'

export interface APIKey {
  id: string
  organizationId: string
  name: string
  hashedKey: string
  createdAt: string
  revokedAt?: string
  rateLimitPerMinute: number
  rateLimitPerHour: number
}

/**
 * Hash an API key for storage
 */
export function hashAPIKey(key: string): string {
  return crypto.createHash('sha256').update(key).digest('hex')
}

/**
 * Verify API key
 */
export async function verifyAPIKey(key: string): Promise<APIKey | null> {
  const supabase = await createClient()
  const hashed = hashAPIKey(key)
  
  const { data: apiKey } = await supabase
    .from('api_keys')
    .select('*')
    .eq('hashed_key', hashed)
    .is('revoked_at', null)
    .single()
  
  if (!apiKey) {
    return null
  }
  
  // Update last used
  await supabase
    .from('api_keys')
    .update({ last_used_at: new Date().toISOString() })
    .eq('id', apiKey.id)
  
  return {
    id: apiKey.id,
    organizationId: apiKey.organization_id,
    name: apiKey.name,
    hashedKey: apiKey.hashed_key,
    createdAt: apiKey.created_at,
    revokedAt: apiKey.revoked_at || undefined,
    rateLimitPerMinute: apiKey.rate_limit_per_minute,
    rateLimitPerHour: apiKey.rate_limit_per_hour,
  }
}

/**
 * Create a new API key
 */
export async function createAPIKey(
  organizationId: string,
  name: string
): Promise<{ key: string; apiKey: APIKey }> {
  const supabase = await createClient()
  
  // Generate key (format: ek_live_...)
  const keyBytes = crypto.randomBytes(32)
  const key = `ek_live_${keyBytes.toString('base64url')}`
  const hashed = hashAPIKey(key)
  
  const { data: apiKey, error } = await supabase
    .from('api_keys')
    .insert({
      organization_id: organizationId,
      name,
      hashed_key: hashed,
      rate_limit_per_minute: 60,
      rate_limit_per_hour: 1000,
    })
    .select()
    .single()
  
  if (error || !apiKey) {
    throw new Error(`Failed to create API key: ${error?.message}`)
  }
  
  return {
    key, // Return plaintext key only once
    apiKey: {
      id: apiKey.id,
      organizationId: apiKey.organization_id,
      name: apiKey.name,
      hashedKey: apiKey.hashed_key,
      createdAt: apiKey.created_at,
      revokedAt: apiKey.revoked_at || undefined,
      rateLimitPerMinute: apiKey.rate_limit_per_minute,
      rateLimitPerHour: apiKey.rate_limit_per_hour,
    },
  }
}

/**
 * Revoke an API key
 */
export async function revokeAPIKey(apiKeyId: string): Promise<void> {
  const supabase = await createClient()
  
  await supabase
    .from('api_keys')
    .update({ revoked_at: new Date().toISOString() })
    .eq('id', apiKeyId)
}
