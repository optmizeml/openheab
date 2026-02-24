/**
 * Normalize proof bundle from various schema variants so proof pages never render empty when proof exists.
 * Accepts: { proofAnchors }, { proof_anchors }, stringified JSON, nested { proofBundle: { ... } }.
 */

export interface ProofAnchor {
  type: string
  value: string
  timestamp?: string
  description?: string
}

export interface NormalizedProofBundle {
  proofAnchors: ProofAnchor[]
}

function isProofAnchorLike(o: unknown): o is ProofAnchor {
  return (
    o != null &&
    typeof o === 'object' &&
    typeof (o as Record<string, unknown>).type === 'string' &&
    typeof (o as Record<string, unknown>).value === 'string'
  )
}

function toProofAnchor(o: unknown): ProofAnchor {
  if (isProofAnchorLike(o)) {
    return {
      type: o.type,
      value: o.value,
      ...(o.timestamp != null && { timestamp: String(o.timestamp) }),
      ...(o.description != null && { description: String(o.description) }),
    }
  }
  const obj = o && typeof o === 'object' ? (o as Record<string, unknown>) : {}
  return {
    type: typeof obj.type === 'string' ? obj.type : 'unknown',
    value: typeof obj.value === 'string' ? obj.value : String(obj.value ?? ''),
    ...(obj.timestamp != null && { timestamp: String(obj.timestamp) }),
    ...(obj.description != null && { description: String(obj.description) }),
  }
}

function extractAnchors(value: unknown): ProofAnchor[] {
  if (value == null) return []
  if (Array.isArray(value)) {
    return value.map(toProofAnchor).filter((a) => a.type && a.value)
  }
  if (typeof value === 'object' && !Array.isArray(value)) {
    const obj = value as Record<string, unknown>
    if (obj.proofAnchors != null) return extractAnchors(obj.proofAnchors)
    if (obj.proof_anchors != null) return extractAnchors(obj.proof_anchors)
  }
  return []
}

/**
 * Normalize any proof bundle shape to { proofAnchors: ProofAnchor[] }.
 * Handles: { proofAnchors }, { proof_anchors }, stringified JSON, { proofBundle: { ... } }.
 */
export function normalizeProofBundle(input: unknown): NormalizedProofBundle {
  if (input == null) return { proofAnchors: [] }

  if (typeof input === 'string') {
    try {
      input = JSON.parse(input) as unknown
    } catch {
      return { proofAnchors: [] }
    }
  }

  if (typeof input !== 'object' || input === null) return { proofAnchors: [] }

  const obj = input as Record<string, unknown>

  if (obj.proofBundle != null && typeof obj.proofBundle === 'object') {
    return normalizeProofBundle(obj.proofBundle)
  }

  const fromCamel = extractAnchors(obj.proofAnchors)
  const fromSnake = extractAnchors(obj.proof_anchors)
  const combined = fromCamel.length ? fromCamel : fromSnake

  return { proofAnchors: combined }
}
