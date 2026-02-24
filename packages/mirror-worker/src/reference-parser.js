/**
 * Reference Parser — Extract executionos://ref/... and [Execution Reference] blocks
 */

const REFERENCE_URL_PATTERN = /executionos:\/\/ref\/([a-f0-9-]+)(?:\/([a-f0-9]+))?/gi
const REFERENCE_BLOCK_PATTERN = /\[Execution Reference\]\s*([a-f0-9-]+)(?:\s+([a-f0-9]+))?/gi

/**
 * Parse machine reference URL or block
 */
export function parseMachineReference(text) {
  if (!text) return null

  // Try URL format: executionos://ref/{executionEventId}/{receiptHash?}
  const urlMatch = REFERENCE_URL_PATTERN.exec(text)
  if (urlMatch) {
    return {
      executionEventId: urlMatch[1],
      receiptHash: urlMatch[2] || null,
    }
  }

  // Try block format: [Execution Reference] {executionEventId} {receiptHash?}
  const blockMatch = REFERENCE_BLOCK_PATTERN.exec(text)
  if (blockMatch) {
    return {
      executionEventId: blockMatch[1],
      receiptHash: blockMatch[2] || null,
    }
  }

  return null
}

/**
 * Extract all reference blocks from text
 */
export function extractReferenceBlocks(text) {
  if (!text) return []

  const refs = []
  
  // Extract URL references
  let match
  REFERENCE_URL_PATTERN.lastIndex = 0
  while ((match = REFERENCE_URL_PATTERN.exec(text)) !== null) {
    refs.push(match[0])
  }

  // Extract block references
  REFERENCE_BLOCK_PATTERN.lastIndex = 0
  while ((match = REFERENCE_BLOCK_PATTERN.exec(text)) !== null) {
    refs.push(match[0])
  }

  return [...new Set(refs)] // Deduplicate
}
