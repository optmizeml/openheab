/**
 * V12.3 — Data Integrity Assertions
 * Before returning ANY response, assert no forbidden keys.
 * Fail at build/test time if violated.
 */

const FORBIDDEN_KEYS = [
  'plan',
  'steps',
  'payload',
  'org_id',
  'organization_id',
  'internal_id',
  'template_id',
  'selector',
  'runtime_command',
  'domain_context_raw',
  'reasoning_chain',
  'error_stack',
  'subject_fingerprint',
  'subject_hash',
]

/**
 * Assert object has none of the forbidden keys (shallow).
 * Throws in development/test so tests can fail build.
 */
export function assertNoLeak(obj: unknown): void {
  if (obj === null || typeof obj !== 'object') return

  const record = obj as Record<string, unknown>
  for (const key of Object.keys(record)) {
    if (FORBIDDEN_KEYS.includes(key)) {
      const err = new Error(`[DataIntegrity] Forbidden key in response: ${key}`)
      if (typeof process !== 'undefined' && (process.env?.NODE_ENV === 'test' || process.env?.CI === 'true')) {
        throw err
      }
      if (process.env?.NODE_ENV === 'development') {
        console.error(err.message)
      }
    }
    // Recurse into nested objects (one level)
    if (record[key] !== null && typeof record[key] === 'object' && !Array.isArray(record[key])) {
      assertNoLeak(record[key])
    }
  }
}

/**
 * Sanitize response for public/operator: strip any forbidden keys.
 */
export function sanitizeResponse<T extends Record<string, unknown>>(obj: T): T {
  const out = { ...obj }
  for (const key of FORBIDDEN_KEYS) {
    if (key in out) delete out[key]
  }
  return out
}
