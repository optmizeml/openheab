/**
 * PHASE 4: Browser Proof Capture
 * 
 * Ensures every browser step captures:
 * - Screenshot hash
 * - DOM snapshot hash
 * - URL
 * - Timestamp
 * 
 * Stores in proof bundle and shows user "proof anchors"
 */

import { createHash } from 'crypto'

export interface BrowserProofAnchor {
  type: 'screenshot' | 'dom_snapshot' | 'url' | 'timestamp'
  value: string
  hash?: string
  timestamp: string
  description: string
}

export interface BrowserStepProof {
  stepId: string
  stepName: string
  url: string
  timestamp: string
  anchors: BrowserProofAnchor[]
  screenshot?: string // Base64
  domSnapshot?: string // Full DOM
  screenshotHash: string
  domHash: string
}

/**
 * Capture proof for a browser step
 */
export async function captureBrowserStepProof(
  stepId: string,
  stepName: string,
  url: string,
  screenshot?: string,
  domSnapshot?: string
): Promise<BrowserStepProof> {
  const timestamp = new Date().toISOString()
  
  // Generate hashes
  const screenshotHash = screenshot ? hashContent(screenshot) : ''
  const domHash = domSnapshot ? hashContent(domSnapshot) : ''
  
  // Create proof anchors
  const anchors: BrowserProofAnchor[] = [
    {
      type: 'url',
      value: url,
      timestamp,
      description: `URL at time of step: ${stepName}`,
    },
    {
      type: 'timestamp',
      value: timestamp,
      timestamp,
      description: `Step execution timestamp`,
    },
  ]
  
  if (screenshot) {
    anchors.push({
      type: 'screenshot',
      value: screenshot.substring(0, 100), // Preview
      hash: screenshotHash,
      timestamp,
      description: `Screenshot hash for step: ${stepName}`,
    })
  }
  
  if (domSnapshot) {
    anchors.push({
      type: 'dom_snapshot',
      value: domSnapshot.substring(0, 200), // Preview
      hash: domHash,
      timestamp,
      description: `DOM snapshot hash for step: ${stepName}`,
    })
  }
  
  return {
    stepId,
    stepName,
    url,
    timestamp,
    anchors,
    screenshot,
    domSnapshot,
    screenshotHash,
    domHash,
  }
}

/**
 * Hash content using SHA-256
 */
function hashContent(content: string): string {
  return createHash('sha256').update(content).digest('hex')
}

/**
 * Format proof anchors for display
 */
export function formatProofAnchors(proof: BrowserStepProof): string {
  const anchorLines = proof.anchors.map(anchor => {
    switch (anchor.type) {
      case 'screenshot':
        return `📸 Screenshot: ${anchor.hash?.substring(0, 16)}...`
      case 'dom_snapshot':
        return `📄 DOM: ${anchor.hash?.substring(0, 16)}...`
      case 'url':
        return `🔗 URL: ${anchor.value}`
      case 'timestamp':
        return `⏰ Time: ${new Date(anchor.value).toLocaleString()}`
      default:
        return `${anchor.description}: ${anchor.value}`
    }
  })
  
  return anchorLines.join('\n')
}
