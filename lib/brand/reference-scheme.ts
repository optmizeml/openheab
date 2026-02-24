/**
 * OpenHeab — Reference scheme compatibility
 * Accepts openheab://ref, executionos://ref, /api/public/clearing/, /public/v/
 * Single source for parsing; display uses openheab://ref by default.
 */

const REF_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/

function sanitizeId(id: string): string | null {
  if (!id || typeof id !== 'string') return null
  const trimmed = id.trim()
  return REF_ID_REGEX.test(trimmed) ? trimmed : null
}

export interface ParsedReference {
  executionEventId: string
}

/**
 * Parse a reference string or path into executionEventId.
 * Supports:
 * - openheab://ref/<id>
 * - executionos://ref/<id>
 * - /api/public/clearing/<id>
 * - /public/v/<id>
 * - Bare <id> (if it looks like an execution event id)
 */
export function parseReference(input: string): ParsedReference | null {
  if (!input || typeof input !== 'string') return null
  const s = input.trim()

  const openheabRef = /^openheab:\/\/ref\/(.+)$/.exec(s)
  if (openheabRef) {
    const id = sanitizeId(openheabRef[1])
    return id ? { executionEventId: id } : null
  }

  const executionosRef = /^executionos:\/\/ref\/(.+)$/.exec(s)
  if (executionosRef) {
    const id = sanitizeId(executionosRef[1])
    return id ? { executionEventId: id } : null
  }

  const clearingPath = /^\/api\/public\/clearing\/([^/]+)\/?$/.exec(s)
  if (clearingPath) {
    const id = sanitizeId(clearingPath[1])
    return id ? { executionEventId: id } : null
  }

  const publicVPath = /^\/public\/v\/([^/]+)\/?$/.exec(s)
  if (publicVPath) {
    const id = sanitizeId(publicVPath[1])
    return id ? { executionEventId: id } : null
  }

  const bareId = sanitizeId(s)
  if (bareId) return { executionEventId: bareId }

  return null
}

/** Default display format for copy/share: openheab://ref/<id> */
export function formatReference(executionEventId: string): string {
  return `openheab://ref/${executionEventId}`
}
