/**
 * Secrets Vault
 * 
 * PHASE 21 — SECRETS VAULT + PERMISSION POLICY ENGINE
 * 
 * Encrypted secrets vault per user/tenant:
 * - Encrypted storage
 * - Secrets never returned to client
 * - Audit logging with tamper-evident hashes
 */

import { createClient } from '@/lib/supabase/server'
import crypto from 'crypto'

export interface Secret {
  id: string
  userId: string
  name: string
  value: string // Encrypted
  type: 'api_key' | 'password' | 'token' | 'credential' | 'other'
  description?: string
  tags?: string[]
  createdAt: string
  updatedAt: string
  lastAccessedAt?: string
}

export interface SecretMetadata {
  id: string
  name: string
  type: string
  description?: string
  tags?: string[]
  createdAt: string
  updatedAt: string
  lastAccessedAt?: string
}

/**
 * Encryption key (in production, would use proper key management)
 */
function getEncryptionKey(userId: string): string {
  // In production, would use:
  // - AWS KMS
  // - HashiCorp Vault
  // - Azure Key Vault
  // - etc.
  
  // For now, derive from user ID + environment variable
  const masterKey = process.env.SECRETS_MASTER_KEY || 'default-master-key-change-in-production'
  return crypto.createHash('sha256').update(`${masterKey}:${userId}`).digest('hex').substring(0, 32)
}

/**
 * Encrypt secret value
 */
function encryptSecret(value: string, userId: string): string {
  const key = getEncryptionKey(userId)
  const iv = crypto.randomBytes(16)
  const cipher = crypto.createCipheriv('aes-256-cbc', Buffer.from(key, 'hex'), iv)
  
  let encrypted = cipher.update(value, 'utf8', 'hex')
  encrypted += cipher.final('hex')
  
  // Prepend IV to encrypted data
  return iv.toString('hex') + ':' + encrypted
}

/**
 * Decrypt secret value
 */
function decryptSecret(encrypted: string, userId: string): string {
  const key = getEncryptionKey(userId)
  const parts = encrypted.split(':')
  const iv = Buffer.from(parts[0], 'hex')
  const encryptedData = parts[1]
  
  const decipher = crypto.createDecipheriv('aes-256-cbc', Buffer.from(key, 'hex'), iv)
  
  let decrypted = decipher.update(encryptedData, 'hex', 'utf8')
  decrypted += decipher.final('utf8')
  
  return decrypted
}

/**
 * Store secret in vault
 */
export async function storeSecret(
  userId: string,
  name: string,
  value: string,
  type: Secret['type'],
  options?: {
    description?: string
    tags?: string[]
  }
): Promise<Secret> {
  const supabase = await createClient()

  // Encrypt value
  const encryptedValue = encryptSecret(value, userId)

  const secretId = `secret_${Date.now()}_${Math.random().toString(36).substring(7)}`
  const now = new Date().toISOString()

  const secret: Secret = {
    id: secretId,
    userId,
    name,
    value: encryptedValue,
    type,
    description: options?.description,
    tags: options?.tags,
    createdAt: now,
    updatedAt: now,
  }

  // Store encrypted secret
  await supabase.from('secrets_vault').insert({
    id: secret.id,
    user_id: userId,
    name: secret.name,
    value: secret.value, // Encrypted
    type: secret.type,
    description: secret.description,
    tags: secret.tags ? JSON.stringify(secret.tags) : null,
    created_at: secret.createdAt,
    updated_at: secret.updatedAt,
  })

  // Log audit event
  await logAuditEvent(userId, 'secret_created', {
    secretId: secret.id,
    secretName: secret.name,
    secretType: secret.type,
  })

  return secret
}

/**
 * Get secret (decrypted) - only for server-side use
 */
export async function getSecret(
  secretId: string,
  userId: string
): Promise<string | null> {
  const supabase = await createClient()

  try {
    const { data: secret } = await supabase
      .from('secrets_vault')
      .select('*')
      .eq('id', secretId)
      .eq('user_id', userId)
      .single()

    if (!secret) {
      return null
    }

    // Decrypt value
    const decryptedValue = decryptSecret(secret.value, userId)

    // Update last accessed
    await supabase
      .from('secrets_vault')
      .update({ last_accessed_at: new Date().toISOString() })
      .eq('id', secretId)

    // Log audit event
    await logAuditEvent(userId, 'secret_accessed', {
      secretId: secret.id,
      secretName: secret.name,
    })

    return decryptedValue
  } catch (error) {
    console.warn('Failed to get secret:', error)
    return null
  }
}

/**
 * List secrets (metadata only, no values)
 */
export async function listSecrets(userId: string): Promise<SecretMetadata[]> {
  const supabase = await createClient()

  try {
    const { data: secrets } = await supabase
      .from('secrets_vault')
      .select('id, name, type, description, tags, created_at, updated_at, last_accessed_at')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })

    if (!secrets) {
      return []
    }

    return secrets.map(s => ({
      id: s.id,
      name: s.name,
      type: s.type,
      description: s.description,
      tags: s.tags ? JSON.parse(s.tags) : undefined,
      createdAt: s.created_at,
      updatedAt: s.updated_at,
      lastAccessedAt: s.last_accessed_at,
    }))
  } catch (error) {
    console.warn('Failed to list secrets:', error)
    return []
  }
}

/**
 * Update secret
 */
export async function updateSecret(
  secretId: string,
  userId: string,
  updates: {
    value?: string
    name?: string
    description?: string
    tags?: string[]
  }
): Promise<Secret | null> {
  const supabase = await createClient()

  try {
    const existing = await supabase
      .from('secrets_vault')
      .select('*')
      .eq('id', secretId)
      .eq('user_id', userId)
      .single()

    if (!existing.data) {
      return null
    }

    const updateData: any = {
      updated_at: new Date().toISOString(),
    }

    if (updates.name) {
      updateData.name = updates.name
    }
    if (updates.description !== undefined) {
      updateData.description = updates.description
    }
    if (updates.tags) {
      updateData.tags = JSON.stringify(updates.tags)
    }
    if (updates.value) {
      // Encrypt new value
      updateData.value = encryptSecret(updates.value, userId)
    }

    await supabase
      .from('secrets_vault')
      .update(updateData)
      .eq('id', secretId)

    // Log audit event
    await logAuditEvent(userId, 'secret_updated', {
      secretId,
      updatedFields: Object.keys(updates),
    })

    const { data: updated } = await supabase
      .from('secrets_vault')
      .select('*')
      .eq('id', secretId)
      .single()

    if (!updated) {
      return null
    }

    return {
      id: updated.id,
      userId: updated.user_id,
      name: updated.name,
      value: updated.value, // Still encrypted
      type: updated.type,
      description: updated.description,
      tags: updated.tags ? JSON.parse(updated.tags) : undefined,
      createdAt: updated.created_at,
      updatedAt: updated.updated_at,
      lastAccessedAt: updated.last_accessed_at,
    }
  } catch (error) {
    console.warn('Failed to update secret:', error)
    return null
  }
}

/**
 * Delete secret
 */
export async function deleteSecret(secretId: string, userId: string): Promise<boolean> {
  const supabase = await createClient()

  try {
    // Log audit event before deletion
    await logAuditEvent(userId, 'secret_deleted', {
      secretId,
    })

    await supabase
      .from('secrets_vault')
      .delete()
      .eq('id', secretId)
      .eq('user_id', userId)

    return true
  } catch (error) {
    console.warn('Failed to delete secret:', error)
    return false
  }
}

/**
 * Log audit event with tamper-evident hash
 */
async function logAuditEvent(
  userId: string,
  action: string,
  metadata: Record<string, any>
): Promise<void> {
  const supabase = await createClient()

  const event = {
    userId,
    action,
    metadata,
    timestamp: new Date().toISOString(),
  }

  // Generate hash of event (tamper-evident)
  const eventString = JSON.stringify(event)
  const hash = crypto.createHash('sha256').update(eventString).digest('hex')

  // Get previous hash for chain
  const { data: lastEvent } = await supabase
    .from('audit_logs')
    .select('hash')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(1)
    .single()

  const previousHash = lastEvent?.hash || null
  const chainHash = previousHash
    ? crypto.createHash('sha256').update(`${previousHash}:${hash}`).digest('hex')
    : hash

  await supabase.from('audit_logs').insert({
    user_id: userId,
    action,
    metadata: JSON.stringify(metadata),
    hash,
    previous_hash: previousHash,
    chain_hash: chainHash,
    created_at: event.timestamp,
  })
}

/**
 * Verify audit log integrity
 */
export async function verifyAuditLogIntegrity(userId: string): Promise<{
  valid: boolean
  errors: string[]
}> {
  const supabase = await createClient()
  const errors: string[] = []

  try {
    const { data: events } = await supabase
      .from('audit_logs')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: true })

    if (!events || events.length === 0) {
      return { valid: true, errors: [] }
    }

    let previousHash: string | null = null

    for (const event of events) {
      // Verify event hash
      const eventString = JSON.stringify({
        userId: event.user_id,
        action: event.action,
        metadata: JSON.parse(event.metadata),
        timestamp: event.created_at,
      })
      const expectedHash = crypto.createHash('sha256').update(eventString).digest('hex')

      if (event.hash !== expectedHash) {
        errors.push(`Event ${event.id} hash mismatch`)
      }

      // Verify chain
      if (previousHash !== event.previous_hash) {
        errors.push(`Event ${event.id} chain broken`)
      }

      // Verify chain hash
      const expectedChainHash = previousHash
        ? crypto.createHash('sha256').update(`${previousHash}:${event.hash}`).digest('hex')
        : event.hash

      if (event.chain_hash !== expectedChainHash) {
        errors.push(`Event ${event.id} chain hash mismatch`)
      }

      previousHash = event.hash
    }

    return {
      valid: errors.length === 0,
      errors,
    }
  } catch (error) {
    return {
      valid: false,
      errors: [`Verification failed: ${error}`],
    }
  }
}
