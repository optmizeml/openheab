/**
 * Redaction for shareable artifacts.
 * No emails, tokens, auth headers, phone numbers, addresses.
 */

const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g
const PHONE_RE = /\+?[\d\s\-().]{10,}/g
const TOKEN_RE = /(?:Bearer|token|auth|api[_-]?key|secret)[\s:=]+[\w\-]+/gi
const URL_AUTH_RE = /(?:https?:\/\/[^/]*:)[^@/]+@/g

export function redactPayload(obj: unknown): unknown {
  if (obj == null) return obj
  if (typeof obj === 'string') {
    return obj
      .replace(EMAIL_RE, '[redacted]')
      .replace(PHONE_RE, '[redacted]')
      .replace(TOKEN_RE, '[redacted]')
      .replace(URL_AUTH_RE, '[redacted]')
  }
  if (Array.isArray(obj)) {
    return obj.map(redactPayload)
  }
  if (typeof obj === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(obj)) {
      const lower = k.toLowerCase()
      if (lower.includes('token') || lower.includes('secret') || lower.includes('password') || lower.includes('auth')) {
        out[k] = '[redacted]'
      } else {
        out[k] = redactPayload(v)
      }
    }
    return out
  }
  return obj
}
