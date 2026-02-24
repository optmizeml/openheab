/**
 * Browser proof schema and minimum proof requirements.
 * OPEN_WORLD browser step is ONLY "executed" when minimum proof exists.
 */

export type BrowserProofAnchorType = 'screenshot' | 'url' | 'dom' | 'download' | 'form_submission'

export interface BrowserProofAnchor {
  type: BrowserProofAnchorType
  value: string
  timestamp: string
  description?: string
}

/**
 * Minimum proof set for "executed" browser step:
 * - Standard: url + (screenshot OR dom)
 * - Strict: url + screenshot + dom (all three)
 */
export function hasMinimumBrowserProof(
  anchors: BrowserProofAnchor[] | null | undefined,
  strict?: boolean
): boolean {
  if (!anchors || anchors.length === 0) return false
  const hasUrl = anchors.some((a) => a.type === 'url' && a.value)
  const hasScreenshot = anchors.some((a) => a.type === 'screenshot' && a.value)
  const hasDom = anchors.some((a) => a.type === 'dom' && a.value)
  if (strict) return hasUrl && hasScreenshot && hasDom
  return hasUrl && (hasScreenshot || hasDom)
}

/**
 * Build browser proof anchors from BrowserOperator3 result proof.
 */
export function buildBrowserProofAnchors(proof: {
  screenshots?: string[]
  finalUrl?: string
  finalTitle?: string
  domSnapshots?: string[]
  pageChanges?: Array<{ from: string; to: string; timestamp: string }>
}): BrowserProofAnchor[] {
  const anchors: BrowserProofAnchor[] = []
  const ts = new Date().toISOString()
  if (proof.finalUrl) {
    anchors.push({ type: 'url', value: proof.finalUrl, timestamp: ts, description: proof.finalTitle || 'Final URL' })
  }
  if (proof.screenshots?.length) {
    proof.screenshots.forEach((s, i) => {
      anchors.push({ type: 'screenshot', value: s, timestamp: ts, description: `Screenshot ${i + 1}` })
    })
  }
  if (proof.domSnapshots?.length) {
    proof.domSnapshots.forEach((d, i) => {
      anchors.push({ type: 'dom', value: d.slice(0, 2000), timestamp: ts, description: `DOM snapshot ${i + 1}` })
    })
  }
  return anchors
}

/**
 * Convert to reliability-terminal proof shape (for event data_json and receipts).
 */
export function toProofAnchorRecord(anchor: BrowserProofAnchor): {
  type: string
  value: string
  timestamp: string
  description: string
} {
  return {
    type: anchor.type,
    value: anchor.value,
    timestamp: anchor.timestamp,
    description: anchor.description || anchor.type,
  }
}
