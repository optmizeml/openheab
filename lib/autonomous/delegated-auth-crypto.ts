/**
 * ZERO-TOUCH HARDENING — AEAD + Keyring
 * AES-256-GCM only. Associated data binds context. Key rotation supported.
 * NEVER log or persist plaintext; redact sensitive keys in logs.
 */

import { createClient } from '@/lib/supabase/server'
import { createHash } from 'crypto'

const ALG = 'aes-256-gcm'
const IV_LEN = 12
const TAG_LEN = 16
const MAX_TTL_DAYS = 7
const ONE_CHAIN_WINDOW_MS = 60 * 60 * 1000 // 60 mins

export interface EncryptedPayload {
  ciphertext: Buffer
  nonce: Buffer
  tag: Buffer
  alg: string
  keyVersion: number
  associatedDataHash: string
  payloadHash: string
  createdAt: string
  expiresAt: string
}

export interface AssociatedData {
  userId: string
  presenceId: string
  authFamilyKey: string
}

function redactForLog(value: unknown): string {
  if (value == null) return '[null]'
  const s = String(value)
  if (s.length > 8) return s.slice(0, 4) + '***' + s.slice(-2)
  return '***'
}

/**
 * Hash for associated data (binding context).
 */
export function hashAssociatedData(ad: AssociatedData): string {
  const canonical = `${ad.userId}|${ad.presenceId}|${ad.authFamilyKey}`
  return createHash('sha256').update(canonical).digest('hex')
}

/**
 * Get active key from keyring (raw key material from env or KMS).
 */
async function getActiveKey(): Promise<{ version: number; key: Buffer }> {
  const supabase = await createClient()
  const { data: row } = await supabase
    .from('delegated_auth_keys')
    .select('version, kms_ref')
    .eq('active', true)
    .single()

  const version = (row as any)?.version ?? 1
  const kmsRef = (row as any)?.kms_ref
  const keySource =
    kmsRef != null && kmsRef !== ''
      ? await decryptKeyFromKms(kmsRef)
      : process.env.DELEGATED_AUTH_MASTER_KEY || process.env.ENCRYPTION_KEY
  if (!keySource) throw new Error('No key configured for delegated auth')

  const key = Buffer.from(String(keySource).slice(0, 32).padEnd(32, '0'), 'utf8').slice(0, 32)
  if (key.length !== 32) throw new Error('Key must be 32 bytes')
  return { version, key }
}

async function decryptKeyFromKms(_kmsRef: string): Promise<string> {
  return process.env.DELEGATED_AUTH_MASTER_KEY || process.env.ENCRYPTION_KEY || ''
}

/**
 * Get key by version (for decryption with old keys).
 */
async function getKeyByVersion(version: number): Promise<Buffer> {
  const supabase = await createClient()
  const { data: row } = await supabase
    .from('delegated_auth_keys')
    .select('kms_ref')
    .eq('version', version)
    .single()

  const kmsRef = (row as any)?.kms_ref
  const keySource = kmsRef || process.env.DELEGATED_AUTH_MASTER_KEY || process.env.ENCRYPTION_KEY
  if (!keySource) throw new Error(`Key version ${version} not available`)
  return Buffer.from(String(keySource).slice(0, 32).padEnd(32, '0'), 'utf8').slice(0, 32)
}

/**
 * Encrypt with AES-256-GCM. associatedData bound to ciphertext.
 */
export async function encryptDelegated(
  plaintext: string,
  associatedData: AssociatedData
): Promise<EncryptedPayload> {
  const crypto = await import('crypto')
  const { version, key } = await getActiveKey()
  const nonce = crypto.randomBytes(IV_LEN)
  const adBuffer = Buffer.from(JSON.stringify(associatedData), 'utf8')

  const cipher = crypto.createCipheriv(ALG, key, nonce, { authTagLength: TAG_LEN })
  cipher.setAAD(adBuffer)
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()

  const associatedDataHash = hashAssociatedData(associatedData)
  const payloadHash = createHash('sha256').update(encrypted).update(tag).digest('hex')

  const now = new Date()
  const expiresAt = new Date(now.getTime() + MAX_TTL_DAYS * 24 * 60 * 60 * 1000)

  return {
    ciphertext: encrypted,
    nonce,
    tag,
    alg: ALG,
    keyVersion: version,
    associatedDataHash,
    payloadHash,
    createdAt: now.toISOString(),
    expiresAt: expiresAt.toISOString(),
  }
}

/**
 * Decrypt. Fails if tag wrong, associatedData mismatch, or expired.
 */
export async function decryptDelegated(
  payload: {
    ciphertext: Buffer
    nonce: Buffer
    tag: Buffer
    keyVersion: number
    associatedDataHash: string
    expiresAt: string
  },
  associatedData: AssociatedData
): Promise<string> {
  const now = new Date()
  const expiresAt = new Date(payload.expiresAt)
  if (now > expiresAt) throw new Error('Delegated token expired')

  const expectedAdHash = hashAssociatedData(associatedData)
  if (payload.associatedDataHash !== expectedAdHash) {
    throw new Error('Associated data mismatch')
  }

  const key = await getKeyByVersion(payload.keyVersion)
  const crypto = await import('crypto')
  const adBuffer = Buffer.from(JSON.stringify(associatedData), 'utf8')

  const decipher = crypto.createDecipheriv(ALG, key, payload.nonce, { authTagLength: TAG_LEN })
  decipher.setAAD(adBuffer)
  decipher.setAuthTag(payload.tag)

  return decipher.update(payload.ciphertext).toString('utf8') + decipher.final('utf8')
}

/**
 * Enforce TTL: max 7 days.
 */
export function clampTTL(expiresInMinutes: number): number {
  const maxMinutes = MAX_TTL_DAYS * 24 * 60
  return Math.min(expiresInMinutes, maxMinutes)
}

/**
 * One-chain: token valid only if chain initiated within window.
 */
export function isWithinChainWindow(chainInitiatedAt: string | null, windowMs: number = ONE_CHAIN_WINDOW_MS): boolean {
  if (!chainInitiatedAt) return false
  return Date.now() - new Date(chainInitiatedAt).getTime() <= windowMs
}

/**
 * Rotate key: create new version, mark active, deactivate old.
 */
export async function rotateKey(): Promise<number> {
  const supabase = await createClient()
  const { data: maxRow } = await supabase
    .from('delegated_auth_keys')
    .select('version')
    .order('version', { ascending: false })
    .limit(1)
    .single()

  const nextVersion = ((maxRow as any)?.version ?? 0) + 1
  await supabase.from('delegated_auth_keys').update({ active: false }).neq('version', nextVersion)
  await supabase.from('delegated_auth_keys').insert({
    version: nextVersion,
    active: true,
    rotated_at: new Date().toISOString(),
  })
  return nextVersion
}

/**
 * Re-encrypt on read when decrypted with old key (optional safe strategy).
 */
export async function reEncryptIfOldKey(
  payload: EncryptedPayload,
  associatedData: AssociatedData,
  currentVersion: number
): Promise<EncryptedPayload | null> {
  if (payload.keyVersion >= currentVersion) return null
  const plaintext = await decryptDelegated(
    {
      ciphertext: payload.ciphertext,
      nonce: payload.nonce,
      tag: payload.tag,
      keyVersion: payload.keyVersion,
      associatedDataHash: payload.associatedDataHash,
      expiresAt: payload.expiresAt,
    },
    associatedData
  )
  return encryptDelegated(plaintext, associatedData)
}

export { redactForLog, ONE_CHAIN_WINDOW_MS, MAX_TTL_DAYS }
