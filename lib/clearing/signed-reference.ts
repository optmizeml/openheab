/**
 * ExecutionOS v2.4 — Signed clearing references. HMAC-SHA256(eventId + timestamp, secret).
 */

import { createHmac, timingSafeEqual } from 'crypto'

const SIG_TTL_MS = 7 * 24 * 60 * 60 * 1000 // 7 days

function getSecret(): string {
  const s = process.env.CLEARING_PUBLIC_SECRET || process.env.CRON_SECRET || ''
  return s || 'default-change-me'
}

/**
 * Produce signature payload: HMAC-SHA256(eventId + timestamp, secret).
 * Timestamp is Unix ms so signature is time-bound.
 */
export function signClearingReference(eventId: string): { sig: string; ts: string } {
  const ts = String(Date.now())
  const payload = eventId + ts
  const sig = createHmac('sha256', getSecret()).update(payload).digest('hex')
  return { sig, ts }
}

/**
 * Build full signed clearing URL with query params.
 */
export function buildSignedClearingUrl(baseUrl: string, eventId: string): string {
  const { sig, ts } = signClearingReference(eventId)
  const base = baseUrl.replace(/\/$/, '')
  return `${base}/api/public/clearing/${eventId}?sig=${sig}&ts=${ts}`
}

/**
 * Verify query signature. Returns true if sig present and valid and not expired.
 */
export function verifyClearingSignature(
  eventId: string,
  sig: string | null,
  ts: string | null
): boolean {
  if (!sig || !ts) return false
  const tsNum = Number(ts)
  if (!Number.isFinite(tsNum) || Date.now() - tsNum > SIG_TTL_MS || tsNum > Date.now()) return false
  const expected = createHmac('sha256', getSecret()).update(eventId + ts).digest('hex')
  if (expected.length !== sig.length) return false
  try {
    return timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(sig, 'hex'))
  } catch {
    return false
  }
}
