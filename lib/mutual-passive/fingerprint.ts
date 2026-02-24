/**
 * COUNTERPARTY FINGERPRINT DERIVATION — MPNL
 * 
 * Derives domain-level fingerprint for counterparty identification.
 * No PII storage. Aligns with encounter tracking.
 */

import { createHash } from 'crypto'

export interface FingerprintInput {
  referrerDomain?: string
  adapterAccountId?: string
  emailDomain?: string
}

/**
 * Derive counterparty fingerprint from various sources.
 * Priority: referrer domain > adapter account id > email domain.
 * Returns null if no source provided.
 */
export function deriveCounterpartyFingerprint(
  input: FingerprintInput
): string | null {
  // Priority 1: Referrer domain
  if (input.referrerDomain) {
    return `referrer:${normalizeDomain(input.referrerDomain)}`
  }

  // Priority 2: Adapter account id (hashed)
  if (input.adapterAccountId) {
    const hash = createHash('sha256').update(input.adapterAccountId).digest('hex').slice(0, 16)
    return `acct:${hash}`
  }

  // Priority 3: Email domain (domain only, not full email)
  if (input.emailDomain) {
    return `email_domain:${normalizeDomain(input.emailDomain)}`
  }

  return null
}

/**
 * Normalize domain (lowercase, strip www, strip trailing dot, punycode-safe).
 */
function normalizeDomain(domain: string): string {
  if (!domain) {
    return ''
  }

  // Lowercase
  let normalized = domain.toLowerCase().trim()

  // Strip www.
  normalized = normalized.replace(/^www\./, '')

  // Strip trailing dot
  normalized = normalized.replace(/\.$/, '')

  // Punycode-safe: if domain contains non-ASCII, encode to punycode
  try {
    // Check if domain contains non-ASCII
    if (/[^\x00-\x7F]/.test(normalized)) {
      // Use punycode encoding (Node.js built-in)
      const punycode = require('punycode')
      const parts = normalized.split('.')
      normalized = parts.map((part) => punycode.toASCII(part)).join('.')
    }
  } catch {
    // Punycode not available or error, use as-is
  }

  return normalized
}
