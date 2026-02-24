/**
 * ExecutionOS v2.3 — Circuit breaker on webhook ingestion spikes. Guard ingestion only.
 */

const WINDOW_MS = 10_000
const MAX_IN_WINDOW = 200
const timestamps: number[] = []

function prune(): void {
  const cutoff = Date.now() - WINDOW_MS
  while (timestamps.length && timestamps[0]! < cutoff) timestamps.shift()
}

/**
 * Returns true if ingestion is allowed; false to return 503.
 */
export function isWebhookIngestionAllowed(): boolean {
  prune()
  if (timestamps.length >= MAX_IN_WINDOW) return false
  timestamps.push(Date.now())
  return true
}
