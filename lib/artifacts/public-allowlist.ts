/**
 * Public artifact allowlist + denylist.
 *
 * Current payload shapes (from share modal + public pages):
 * - Receipt: headline, what_happened[], proof_summary, next_step
 * - Brief: content
 * - Before/After: input_summary, output_preview
 *
 * Public pages read: /r/outcome/[id] (receipt), /r/brief/[id], /r/before-after/[id]
 */

export type PublicArtifactType = 'receipt' | 'brief' | 'before_after'

const PAYLOAD_MAX_BYTES = 30 * 1024 // 30kb
const STRING_MAX_CHARS = 400

// Denylist: keys containing these (case-insensitive) are stripped
const DENY_KEYS = [
  'token', 'secret', 'apikey', 'authorization', 'cookie', 'bearer', 'refresh',
  'password', 'private', 'supabase', 'service_role', 'whsec', 'sk_',
]

// Value patterns that must be redacted
const BEARER_RE = /Bearer\s+[A-Za-z0-9\-._~+/]+=*/g
const SK_LIVE_RE = /sk_(live|test)_[A-Za-z0-9]+/g
const WHSEC_RE = /whsec_[A-Za-z0-9]+/g
const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g
const PHONE_RE = /\+?[\d\s\-().]{10,}/g

// Allowed top-level keys per type (snake_case and camelCase for compatibility)
const RECEIPT_KEYS = new Set([
  'headline', 'confirmation', 'what_happened', 'whatHappened', 'next_step', 'nextStep',
  'proof_summary', 'proofAnchors', 'handled', 'createdAt', 'created_at',
])
const BRIEF_KEYS = new Set([
  'goal', 'constraints', 'planPreview', 'plan_preview', 'assumptions', 'content', 'createdAt', 'created_at',
])
const BEFORE_AFTER_KEYS = new Set([
  'before', 'after', 'delta', 'input_summary', 'output_preview', 'createdAt', 'created_at',
])

function truncate(s: string, max = STRING_MAX_CHARS): string {
  if (typeof s !== 'string') return ''
  return s.length > max ? s.slice(0, max) + '…' : s
}

function denylistRedactValue(v: unknown): unknown {
  if (v == null) return v
  if (typeof v === 'string') {
    return v
      .replace(BEARER_RE, '[redacted]')
      .replace(SK_LIVE_RE, '[redacted]')
      .replace(WHSEC_RE, '[redacted]')
      .replace(EMAIL_RE, '[redacted]')
      .replace(PHONE_RE, '[redacted]')
  }
  if (Array.isArray(v)) return v.map(denylistRedactValue)
  if (typeof v === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, val] of Object.entries(v)) {
      const lower = k.toLowerCase()
      if (DENY_KEYS.some((d) => lower.includes(d))) continue
      out[k] = denylistRedactValue(val)
    }
    return out
  }
  return v
}

function isDenylistKey(key: string): boolean {
  const lower = key.toLowerCase()
  return DENY_KEYS.some((d) => lower.includes(d))
}

function truncateValue(v: unknown): unknown {
  if (v == null) return v
  if (typeof v === 'string') return truncate(v)
  if (Array.isArray(v)) return v.slice(0, 50).map((x) => truncateValue(x))
  if (typeof v === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, val] of Object.entries(v)) {
      out[k] = truncateValue(val)
    }
    return out
  }
  return v
}

function redactUrlSecrets(url: string): string {
  return url
    .replace(BEARER_RE, '[redacted]')
    .replace(SK_LIVE_RE, '[redacted]')
    .replace(WHSEC_RE, '[redacted]')
}

/**
 * Safe proof anchor shape for public: { type: 'url', value: 'https://…', timestamp?, description? }
 * Drop dom, base64, or huge blobs. Redact secrets from URL values.
 */
export function sanitizeProofAnchorsForPublic(anchors: unknown): Array<{ type: string; value: string; timestamp?: string; description?: string }> {
  if (!Array.isArray(anchors)) return []
  const MAX_URL_LEN = 2000
  const result: Array<{ type: string; value: string; timestamp?: string; description?: string }> = []
  for (const a of anchors) {
    if (!a || typeof a !== 'object') continue
    const obj = a as Record<string, unknown>
    const type = String(obj.type ?? '').toLowerCase()
    let value = String(obj.value ?? '')
    // Redact secrets from URL
    value = redactUrlSecrets(value)
    if (value.includes('sk_') || value.includes('whsec_') || value.includes('Bearer ')) continue
    // Allow url type only; validate URL; drop base64/dom/huge
    if (type === 'url' && value.startsWith('https://') && value.length <= MAX_URL_LEN) {
      result.push({
        type: 'url',
        value: value.slice(0, MAX_URL_LEN),
        timestamp: typeof obj.timestamp === 'string' ? obj.timestamp : undefined,
        description: typeof obj.description === 'string' ? truncate(obj.description, 200) : undefined,
      })
    }
    // Screenshot: only allow reference URLs, never base64
    if (type === 'screenshot' && value.startsWith('https://') && !value.includes('base64') && value.length <= MAX_URL_LEN) {
      result.push({ type: 'screenshot', value: value.slice(0, MAX_URL_LEN) })
    }
    // DOM: default DROP
  }
  return result
}

function getAllowedKeys(type: PublicArtifactType): Set<string> {
  switch (type) {
    case 'receipt': return RECEIPT_KEYS
    case 'brief': return BRIEF_KEYS
    case 'before_after': return BEFORE_AFTER_KEYS
    default: return new Set()
  }
}

/**
 * Sanitize artifact for public display. Allowlist + denylist + truncation.
 */
export function sanitizePublicArtifact(type: PublicArtifactType, input: unknown): Record<string, unknown> {
  const allowedKeys = getAllowedKeys(type)
  const out: Record<string, unknown> = {}

  if (input == null || typeof input !== 'object') {
    return minimalSafeObject('', '')
  }

  const obj = input as Record<string, unknown>

  for (const [k, v] of Object.entries(obj)) {
    if (isDenylistKey(k)) continue
    if (!allowedKeys.has(k)) continue
    let val = denylistRedactValue(v)
    val = truncateValue(val)
    if (k === 'proofAnchors' || k === 'proof_anchors') {
      val = sanitizeProofAnchorsForPublic(v)
    }
    out[k] = val
  }

  // Normalize to canonical field names for public pages
  if (type === 'receipt') {
    out.headline = out.headline ?? out.confirmation ?? 'Handled.'
    out.what_happened = out.what_happened ?? out.whatHappened ?? []
    out.next_step = out.next_step ?? out.nextStep ?? "You're all set."
    if (!out.proof_summary && Array.isArray(out.proofAnchors) && out.proofAnchors.length > 0) {
      out.proof_summary = `Proof: ${(out.proofAnchors as unknown[]).length} anchor(s)`
    }
  }
  if (type === 'brief') {
    out.content = out.content ?? out.goal ?? ''
  }
  if (type === 'before_after') {
    out.input_summary = out.input_summary ?? out.before ?? ''
    out.output_preview = out.output_preview ?? out.after ?? out.delta ?? ''
  }

  out.createdAt = out.createdAt ?? out.created_at ?? new Date().toISOString()
  out.version = 1

  let json = JSON.stringify(out)
  if (json.length > PAYLOAD_MAX_BYTES) {
    const title = String(out.headline ?? out.content ?? out.input_summary ?? 'Handled.').slice(0, 100)
    const summary = String(out.proof_summary ?? out.output_preview ?? '').slice(0, 200)
    return minimalSafeObject(title, summary)
  }
  return out
}

function minimalSafeObject(title: string, summary: string): Record<string, unknown> {
  return {
    title: truncate(title || 'Handled.', 200),
    summary: truncate(summary, 400),
    proofAnchors: [],
    createdAt: new Date().toISOString(),
    version: 1,
  }
}
