/**
 * ZERO-TOUCH EXECUTION CONNECTORS — Secrets Management
 * 
 * AEAD AES-256-GCM encryption with associated data binding (orgId + systemName + connectionId).
 * Reuses pattern from delegated-auth-crypto.ts.
 */

import { createClient } from '@/lib/supabase/server'
import { createHash } from 'crypto'

const ALG = 'aes-256-gcm'
const IV_LEN = 12
const TAG_LEN = 16

export interface AssociatedData {
  organizationId: string
  systemName: string
  connectionId: string
}

export interface EncryptedSecret {
  ciphertext: Buffer
  nonce: Buffer
  tag: Buffer
  keyVersion: number
  associatedDataHash: string
}

/**
 * Get encryption key (from environment or keyring).
 * In production, use proper key management (AWS KMS, HashiCorp Vault, etc.).
 */
async function getEncryptionKey(version: number = 1): Promise<Buffer> {
  const masterKey = process.env.CONNECTOR_SECRETS_MASTER_KEY || process.env.SECRETS_MASTER_KEY || 'default-master-key-change-in-production'
  
  // Derive key from master key + version
  const keyMaterial = `${masterKey}:connector:v${version}`
  return createHash('sha256').update(keyMaterial).digest()
}

/**
 * Hash associated data for AEAD binding.
 */
function hashAssociatedData(ad: AssociatedData): string {
  const json = JSON.stringify({
    organizationId: ad.organizationId,
    systemName: ad.systemName,
    connectionId: ad.connectionId,
  })
  return createHash('sha256').update(json).digest('hex')
}

/**
 * Encrypt connector secret with AEAD AES-256-GCM.
 * Associated data binds orgId + systemName + connectionId to ciphertext.
 */
export async function encryptConnectorSecret(
  plaintext: string,
  associatedData: AssociatedData,
  keyVersion: number = 1
): Promise<EncryptedSecret> {
  const crypto = await import('crypto')
  const key = await getEncryptionKey(keyVersion)
  const nonce = crypto.randomBytes(IV_LEN)
  const adBuffer = Buffer.from(JSON.stringify(associatedData), 'utf8')

  const cipher = crypto.createCipheriv(ALG, key, nonce, { authTagLength: TAG_LEN })
  cipher.setAAD(adBuffer)
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()

  const associatedDataHash = hashAssociatedData(associatedData)

  return {
    ciphertext: encrypted,
    nonce,
    tag,
    keyVersion,
    associatedDataHash,
  }
}

/**
 * Decrypt connector secret.
 * Fails if tag wrong, associated data mismatch, or key version not found.
 */
export async function decryptConnectorSecret(
  encrypted: EncryptedSecret,
  associatedData: AssociatedData
): Promise<string> {
  const expectedAdHash = hashAssociatedData(associatedData)
  if (encrypted.associatedDataHash !== expectedAdHash) {
    throw new Error('Associated data mismatch')
  }

  const key = await getEncryptionKey(encrypted.keyVersion)
  const crypto = await import('crypto')
  const adBuffer = Buffer.from(JSON.stringify(associatedData), 'utf8')

  const decipher = crypto.createDecipheriv(ALG, key, encrypted.nonce, { authTagLength: TAG_LEN })
  decipher.setAAD(adBuffer)
  decipher.setAuthTag(encrypted.tag)

  return decipher.update(encrypted.ciphertext).toString('utf8') + decipher.final('utf8')
}

/**
 * Store encrypted secret in database.
 */
export async function storeConnectorSecret(
  connectionId: string,
  plaintext: string,
  associatedData: AssociatedData
): Promise<void> {
  const supabase = await createClient()
  const encrypted = await encryptConnectorSecret(plaintext, associatedData)

  // Serialize encrypted blob: nonce (12) + tag (16) + ciphertext (variable)
  const encryptedBlob = Buffer.concat([
    encrypted.nonce,
    encrypted.tag,
    encrypted.ciphertext,
  ])

  await supabase.from('connection_secrets').upsert(
    {
      connection_id: connectionId,
      encrypted_blob: encryptedBlob,
      key_version: encrypted.keyVersion,
      associated_data_hash: encrypted.associatedDataHash,
      updated_at: new Date().toISOString(),
    },
    {
      onConflict: 'connection_id',
    }
  )
}

/**
 * Retrieve and decrypt connector secret.
 */
export async function getConnectorSecret(
  connectionId: string,
  associatedData: AssociatedData
): Promise<string | null> {
  const supabase = await createClient()
  const { data: secretRow } = await supabase
    .from('connection_secrets')
    .select('encrypted_blob, key_version, associated_data_hash')
    .eq('connection_id', connectionId)
    .single()

  if (!secretRow) {
    return null
  }

  const blob = Buffer.from(secretRow.encrypted_blob as string, 'base64')
  const nonce = blob.subarray(0, IV_LEN)
  const tag = blob.subarray(IV_LEN, IV_LEN + TAG_LEN)
  const ciphertext = blob.subarray(IV_LEN + TAG_LEN)

  const encrypted: EncryptedSecret = {
    ciphertext,
    nonce,
    tag,
    keyVersion: secretRow.key_version,
    associatedDataHash: secretRow.associated_data_hash,
  }

  return await decryptConnectorSecret(encrypted, associatedData)
}
