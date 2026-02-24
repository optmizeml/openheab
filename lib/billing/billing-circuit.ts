/**
 * Billing write circuit breaker: if N failures in M minutes for a user, block further runs
 * until window expires. Prevents unlimited free usage during ledger outages.
 * Reuses WAITING_ON_USER with "Billing temporarily unavailable. Try again shortly." + Retry CTA.
 */

const WINDOW_MS = 5 * 60 * 1000 // 5 minutes
const FAILURE_THRESHOLD = 5 // N failures in M minutes

/** In-memory per-user failure timestamps (serverless: resets on cold start; acceptable) */
const failureTimestampsByUser = new Map<string, number[]>()

function prune(userId: string): void {
  const list = failureTimestampsByUser.get(userId)
  if (!list) return
  const cutoff = Date.now() - WINDOW_MS
  const kept = list.filter((t) => t >= cutoff)
  if (kept.length === 0) failureTimestampsByUser.delete(userId)
  else failureTimestampsByUser.set(userId, kept)
}

export async function recordBillingWriteFailure(userId: string): Promise<void> {
  prune(userId)
  const list = failureTimestampsByUser.get(userId) ?? []
  list.push(Date.now())
  failureTimestampsByUser.set(userId, list)
}

export async function getBillingCircuitOpen(userId: string): Promise<{ open: boolean }> {
  prune(userId)
  const list = failureTimestampsByUser.get(userId) ?? []
  return { open: list.length >= FAILURE_THRESHOLD }
}
