/**
 * RECEIPT ARTIFACT ENGINE — Portable, Privacy-Safe Receipt Artifacts
 * 
 * Builds deterministic, privacy-safe receipt artifacts from OutcomeOwnership items.
 * Artifacts are portable proof references that can be copied/shared.
 */

import { createHash } from 'crypto'
import type { OutcomeOwnership } from './outcome-ownership'
import { resolveProofBundleHash } from './receipts'
import type { SettlementFinality } from '@/lib/ddl/behavior-headers'
import type { RelianceLevel } from '@/lib/reliance/reliance-engine'

/**
 * ReceiptArtifactCanonical — Deterministic canonical structure (excludes volatile timestamps).
 * This is what gets hashed. issued_at is in envelope only.
 */
export interface ReceiptArtifactCanonical {
  version: 'oor/1'
  outcome_key: string
  receipt_level: 'none' | 'verified' | 'must_rely' | 'insured'
  subject: {
    type: string
    fingerprint: string
  }
  state: {
    value: string
    finality: SettlementFinality
    canonical: boolean
    assumed: boolean
    reliance: RelianceLevel
    authority_stage: 'advisory' | 'blocking' | 'native'
    effective_at: string // ISO8601
  }
  proof: {
    execution_event_id?: string
    verify_url?: string
    ledger_bundle_hash?: string | null
    chain_proof?: Record<string, unknown> | null
  }
  coverage?: {
    covered: boolean
    policy_version?: string | null
  }
  reliance_window?: {
    expires_at?: string | null
  }
  guardian: {
    mode: 'normal' | 'degraded' | 'unsafe' | 'halted'
    restricted: boolean
  }
}

/**
 * ReceiptEnvelope — Wraps canonical artifact with hash and optional signature.
 */
export interface ReceiptEnvelope {
  artifact: ReceiptArtifactCanonical
  artifact_hash: string
  signature?: {
    alg: 'HS256'
    sig: string
    nonce: string
    ts: string
  } | null
  issued_at: string // ISO8601 - volatile, not in canonical
}

/**
 * Legacy ReceiptArtifact interface (for backward compatibility).
 * @deprecated Use ReceiptArtifactCanonical + ReceiptEnvelope
 */
export interface ReceiptArtifact {
  version: string
  outcome_key: string
  organization_id: string
  subject: {
    type: string
    fingerprint: string
  }
  receipt_level: 'none' | 'verified' | 'must_rely' | 'insured'
  canonical: boolean
  finality: SettlementFinality
  assumed: boolean
  reliance_level: RelianceLevel
  reliance_window_expires_at: string | null
  execution_reference: {
    execution_event_id: string
    settlement_id?: string
    authoritative_state_id?: string
  } | null
  proof_bundle_hash: {
    evidence_ledger_record_hash: string | null
    chain_proof_available: boolean
  }
  liability: {
    status: 'covered' | 'not_covered' | 'bypassed' | 'unknown'
    coverage_amount?: number | null
    policy_version?: string
  }
  issued_at: string
  expires_at: string | null
  links: {
    verify_event_url: string
    verify_ledger_url?: string
    receipt_uri: string
  }
}

/**
 * Build receipt artifact from OutcomeOwnership (legacy interface).
 * @deprecated Use buildReceiptEnvelope for new code
 */
export async function buildReceiptArtifact(
  outcome: OutcomeOwnership,
  organizationId: string
): Promise<ReceiptArtifact> {
  // Derive subject from outcome or execution event
  const subjectType = outcome.subject_type || 'outcome'
  const subjectFingerprint = outcome.subject_fingerprint || outcome.outcome_key

  // Build execution reference
  const executionReference = outcome.last_execution_event_id
    ? {
        execution_event_id: outcome.last_execution_event_id,
        settlement_id: undefined,
        authoritative_state_id: undefined,
      }
    : null

  // Resolve proof bundle hash (returns null if not found)
  const proofBundleHash = await resolveProofBundleHash(outcome, organizationId)

  // Determine liability status
  const liabilityStatus: 'covered' | 'not_covered' | 'bypassed' | 'unknown' =
    outcome.receipt_level === 'insured'
      ? 'covered'
      : outcome.liability_coverage_id
        ? 'not_covered' // Has coverage but not insured level
        : 'unknown'

  // Build links
  const verifyEventUrl = outcome.last_execution_event_id
    ? `/api/verify/event/${outcome.last_execution_event_id}`
    : ''
  const receiptUri = `/api/org/${organizationId}/outcomes/${outcome.outcome_key}/receipt`

  // Determine expires_at
  const expiresAt =
    outcome.receipt_level === 'must_rely' || outcome.receipt_level === 'insured'
      ? outcome.reliance_window_expires_at || null
      : null

  const artifact: ReceiptArtifact = {
    version: 'oor-receipt-v1',
    outcome_key: outcome.outcome_key,
    organization_id: organizationId,
    subject: {
      type: subjectType,
      fingerprint: subjectFingerprint,
    },
    receipt_level: outcome.receipt_level || 'none',
    canonical: outcome.canonical ?? false,
    finality: outcome.finality || 'soft',
    assumed: outcome.assumed ?? false,
    reliance_level: outcome.reliance || 'advisory',
    reliance_window_expires_at: outcome.reliance_window_expires_at || null,
    execution_reference: executionReference,
    proof_bundle_hash: {
      evidence_ledger_record_hash: proofBundleHash,
      chain_proof_available: !!outcome.last_execution_event_id, // Assume chain proof available if event exists
    },
    liability: {
      status: liabilityStatus,
      coverage_amount: null, // Never include amounts in receipts (privacy)
      policy_version: undefined,
    },
    issued_at: new Date().toISOString(),
    expires_at: expiresAt,
    links: {
      verify_event_url: verifyEventUrl,
      receipt_uri: receiptUri,
    },
  }

  return artifact
}

/**
 * Validate receipt artifact contains NO PII.
 * Throws error if PII detected.
 * Works with both ReceiptArtifact and ReceiptArtifactCanonical.
 */
export function validateReceiptArtifactNoPII(
  artifact: ReceiptArtifact | ReceiptArtifactCanonical | Record<string, unknown>
): void {
  const errors: string[] = []

  // PII patterns
  const piiPatterns = [
    /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/, // Credit card
    /\b\d{3}-\d{2}-\d{4}\b/, // SSN
    /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/, // Email
    /\$\d+\.?\d*/, // Dollar amounts
    /\b(invoice|receipt|order|account)\s+#?\d{4,}\b/i, // Invoice/order numbers
    /\b\d{8,}\b/, // Long digit sequences (8+)
  ]

  const checkValue = (value: any, path: string): void => {
    if (typeof value === 'string') {
      for (const pattern of piiPatterns) {
        if (pattern.test(value)) {
          errors.push(`PII detected at ${path}: ${value.slice(0, 50)}`)
        }
      }
    } else if (typeof value === 'number') {
      // Check for suspiciously large numbers (potential amounts)
      if (value > 1000000) {
        errors.push(`Suspiciously large number at ${path}: ${value}`)
      }
    } else if (typeof value === 'object' && value !== null) {
      if (Array.isArray(value)) {
        value.forEach((item, index) => {
          checkValue(item, `${path}[${index}]`)
        })
      } else {
        for (const [key, val] of Object.entries(value)) {
          const lowerKey = key.toLowerCase()
          // Check for forbidden keys (but allow coverage_amount when null/undefined)
          if (
            ['merchant', 'email', 'user', 'customer', 'client', 'invoice', 'order', 'account'].some(
              (forbidden) => lowerKey.includes(forbidden)
            )
          ) {
            errors.push(`Forbidden key detected at ${path}.${key}`)
          }
          // Allow "amount" in key names only if value is null/undefined (privacy-safe)
          if (lowerKey.includes('amount') && val != null) {
            errors.push(`Amount value detected at ${path}.${key}`)
          }
          checkValue(val, path ? `${path}.${key}` : key)
        }
      }
    }
  }

  checkValue(artifact, 'artifact')

  if (errors.length > 0) {
    throw new Error(`PII validation failed: ${errors.join('; ')}`)
  }
}

/**
 * Validate receipt artifact contains NO PII (legacy interface).
 * @deprecated Use validateReceiptArtifactNoPII directly
 */
export function validateReceiptArtifactNoPIILegacy(artifact: ReceiptArtifact): void {
  validateReceiptArtifactNoPII(artifact)
}

/**
 * Canonicalize JSON with stable key ordering.
 * Deep sorts all object keys recursively.
 */
export function canonicalizeJson(obj: any): string {
  if (obj === null) {
    return 'null'
  }
  if (obj === undefined) {
    return 'null' // Treat undefined as null for canonicalization
  }

  if (Array.isArray(obj)) {
    return `[${obj.map((item) => canonicalizeJson(item)).join(',')}]`
  }

  if (typeof obj === 'object') {
    const sortedKeys = Object.keys(obj).sort()
    const sortedObj: Record<string, any> = {}
    for (const key of sortedKeys) {
      sortedObj[key] = obj[key]
    }
    const entries = sortedKeys.map((key) => `"${key}":${canonicalizeJson(sortedObj[key])}`)
    return `{${entries.join(',')}}`
  }

  return JSON.stringify(obj)
}

/**
 * Build canonical receipt artifact (excludes issued_at).
 */
export async function buildReceiptArtifactCanonical(
  outcome: OutcomeOwnership,
  organizationId: string,
  guardianMode: 'normal' | 'degraded' | 'unsafe' | 'halted' = 'normal'
): Promise<ReceiptArtifactCanonical> {
  const subjectType = outcome.subject_type || 'outcome'
  const subjectFingerprint = outcome.subject_fingerprint || outcome.outcome_key

  // Resolve proof bundle hash
  const proofBundleHash = await resolveProofBundleHash(outcome, organizationId)

  // Build verify URL
  const verifyUrl = outcome.last_execution_event_id
    ? `/verify/event/${outcome.last_execution_event_id}`
    : undefined

  // Determine coverage
  const coverage: ReceiptArtifactCanonical['coverage'] | undefined =
    outcome.receipt_level === 'insured' || outcome.liability_coverage_id
      ? {
          covered: outcome.receipt_level === 'insured',
          policy_version: undefined, // Never include policy version if it might leak PII
        }
      : undefined

  // Build reliance window
  const relianceWindow: ReceiptArtifactCanonical['reliance_window'] | undefined =
    outcome.reliance_window_expires_at
      ? {
          expires_at: outcome.reliance_window_expires_at,
        }
      : undefined

  // Determine guardian restrictions
  const guardianRestricted = guardianMode !== 'normal'

  // Get authority stage (default to advisory)
  const authorityStage: 'advisory' | 'blocking' | 'native' =
    outcome.authority_stage || 'advisory'

  return {
    version: 'oor/1',
    outcome_key: outcome.outcome_key,
    receipt_level: outcome.receipt_level || 'none',
    subject: {
      type: subjectType,
      fingerprint: subjectFingerprint,
    },
    state: {
      value: outcome.status === 'owned' ? 'owned' : outcome.status, // Map status to state value
      finality: outcome.finality || 'soft',
      canonical: outcome.canonical ?? false,
      assumed: outcome.assumed ?? false,
      reliance: outcome.reliance || 'advisory',
      authority_stage: authorityStage,
      effective_at: outcome.last_verified_at || new Date().toISOString(),
    },
    proof: {
      execution_event_id: outcome.last_execution_event_id,
      verify_url: verifyUrl,
      ledger_bundle_hash: proofBundleHash,
      chain_proof: outcome.last_execution_event_id ? {} : null, // Minimal chain proof
    },
    coverage,
    reliance_window: relianceWindow,
    guardian: {
      mode: guardianMode,
      restricted: guardianRestricted,
    },
  }
}

/**
 * Build receipt envelope (canonical + hash + optional signature).
 */
export async function buildReceiptEnvelope(
  outcome: OutcomeOwnership,
  organizationId: string,
  guardianMode: 'normal' | 'degraded' | 'unsafe' | 'halted' = 'normal'
): Promise<ReceiptEnvelope> {
  // Build canonical artifact
  const artifactCanonical = await buildReceiptArtifactCanonical(
    outcome,
    organizationId,
    guardianMode
  )

  // Validate no PII
  validateReceiptArtifactNoPII(artifactCanonical as any)

  // Compute hash
  const canonicalJson = canonicalizeJson(artifactCanonical)
  const artifactHash = computeArtifactHashCanonical(artifactCanonical)

  // Sign (optional)
  const signature = await signReceiptArtifact(artifactHash)

  return {
    artifact: artifactCanonical,
    artifact_hash: artifactHash,
    signature: signature || null,
    issued_at: new Date().toISOString(),
  }
}

/**
 * Compute artifact hash (SHA256 of canonical JSON of canonical artifact only).
 */
export function computeArtifactHashCanonical(
  artifact: ReceiptArtifactCanonical
): string {
  const canonical = canonicalizeJson(artifact)
  return createHash('sha256').update(canonical).digest('hex')
}

/**
 * Compute artifact hash (SHA256 of canonical JSON).
 * @deprecated Use computeArtifactHashCanonical
 */
export function computeArtifactHash(artifact: ReceiptArtifact): string {
  const canonical = canonicalizeJson(artifact)
  return createHash('sha256').update(canonical).digest('hex')
}

/**
 * Sign receipt artifact hash.
 */
async function signReceiptArtifact(
  artifactHash: string
): Promise<{ alg: 'HS256'; sig: string; nonce: string; ts: string } | null> {
  const secret =
    process.env.RECEIPT_SIGNING_SECRET ||
    process.env.EXECUTIONOS_LEDGER_SIGNING_SECRET ||
    null

  if (!secret) {
    return null
  }

  const { createHmac } = await import('crypto')
  const ts = new Date().toISOString()
  const nonce = createHmac('sha256', Date.now().toString())
    .update(Math.random().toString())
    .digest('hex')
    .slice(0, 16)

  // Sign: HMAC-SHA256(artifact_hash + ":" + ts + ":" + nonce)
  const payload = `${artifactHash}:${ts}:${nonce}`
  const sig = createHmac('sha256', secret).update(payload).digest('hex')

  return {
    alg: 'HS256',
    sig,
    nonce,
    ts,
  }
}

/**
 * Verify receipt signature.
 */
export async function verifyReceiptSignature(
  artifactHash: string,
  signature: { alg: string; sig: string; nonce: string; ts: string }
): Promise<boolean> {
  const secret =
    process.env.RECEIPT_SIGNING_SECRET ||
    process.env.EXECUTIONOS_LEDGER_SIGNING_SECRET ||
    null

  if (!secret || signature.alg !== 'HS256') {
    return false
  }

  const { createHmac, timingSafeEqual } = await import('crypto')

  // Rebuild payload
  const payload = `${artifactHash}:${signature.ts}:${signature.nonce}`

  // Compute expected signature
  const expectedSig = createHmac('sha256', secret).update(payload).digest('hex')

  // Timing-safe comparison
  try {
    return timingSafeEqual(Buffer.from(signature.sig), Buffer.from(expectedSig))
  } catch {
    return false
  }
}

/**
 * Generate plain text receipt.
 */
export function generatePlainTextReceipt(
  envelope: ReceiptEnvelope
): string {
  const { artifact } = envelope
  const lines: string[] = []

  if (artifact.proof.execution_event_id) {
    lines.push(`Execution reference: ${artifact.proof.execution_event_id}`)
  }

  lines.push(`Receipt level: ${artifact.receipt_level}`)

  if (artifact.proof.verify_url) {
    lines.push(`Verify: ${artifact.proof.verify_url}`)
  }

  lines.push(`State: ${artifact.state.value} (${artifact.state.finality})`)

  return lines.join('\n')
}
