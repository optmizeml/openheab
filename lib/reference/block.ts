/**
 * Protocol Distribution Layer — Universal Reference Block Spec
 * Standardized minimal reference format for external artifacts.
 */

export interface ExecutionEventReference {
  executionEventId: string
  state: string
  finality: 'soft' | 'firm' | 'irreversible'
  canonical: boolean
  reliance: 'advisory' | 'safe_to_rely' | 'must_rely'
  verifyUrl: string
  receiptHash?: string | null
}

/**
 * Build human-readable reference block.
 */
export function buildReferenceBlock(event: ExecutionEventReference): string {
  const lines = [
    '[Execution Reference]',
    `Event: ${event.executionEventId}`,
    `State: ${event.state}`,
    `Finality: ${event.finality}`,
    `Canonical: ${event.canonical ? 'true' : 'false'}`,
    `Reliance: ${event.reliance}`,
    `Verify: ${event.verifyUrl}`,
  ]
  if (event.receiptHash) {
    lines.push(`Hash: ${event.receiptHash}`)
  }
  return lines.join('\n')
}

/**
 * Build compact reference (single line, minimal).
 */
export function buildCompactReference(event: ExecutionEventReference): string {
  const parts = [event.executionEventId]
  if (event.receiptHash) {
    parts.push(event.receiptHash.slice(0, 8))
  }
  return `[Execution Reference: ${parts.join('.')}] Verify: ${event.verifyUrl}`
}

/**
 * Build machine-readable reference (executionos:// protocol).
 * Format: executionos://ref/v1/[executionEventId] or executionos://ref/v1/[executionEventId].[receiptHash]
 */
export function buildMachineReference(event: ExecutionEventReference): string {
  const parts = [event.executionEventId]
  if (event.receiptHash) {
    parts.push(event.receiptHash)
  }
  return `executionos://ref/v1/${parts.join('.')}`
}

/**
 * Parse machine reference from string.
 * Supports both v1 format (executionos://ref/v1/...) and legacy format (executionos://ref/...)
 */
export function parseMachineReference(ref: string): {
  executionEventId: string
  receiptHash?: string | null
} | null {
  // Try v1 format first: executionos://ref/v1/[id] or executionos://ref/v1/[id].[hash]
  let match = ref.match(/^executionos:\/\/ref\/v1\/([^.]+)(?:\.(.+))?$/)
  if (match) {
    return {
      executionEventId: match[1],
      receiptHash: match[2] || null,
    }
  }
  // Fallback to legacy format: executionos://ref/[id] or executionos://ref/[id].[hash]
  match = ref.match(/^executionos:\/\/ref\/([^.]+)(?:\.(.+))?$/)
  if (match) {
    return {
      executionEventId: match[1],
      receiptHash: match[2] || null,
    }
  }
  return null
}

/**
 * Detect if text contains any reference format.
 */
export function containsReference(text: string): boolean {
  return (
    text.includes('executionos://ref/') ||
    text.includes('[Execution Reference]') ||
    /\[Execution Reference:/.test(text)
  )
}
