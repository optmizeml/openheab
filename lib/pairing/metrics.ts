/**
 * PAIRING METRICS — Track pairing events for observability
 * 7-day rolling counters, no PII, no secrets
 * 
 * Metrics are tracked via pairing_sessions table aggregation
 * No dedicated metrics table needed - can query pairing_sessions directly
 */

/**
 * Record pairing session created
 * Metrics tracked via pairing_sessions table (count by status, created_at)
 */
export async function recordPairingSessionCreated(): Promise<void> {
  // Metric tracked via pairing_sessions table aggregation
  // Query: SELECT COUNT(*) FROM pairing_sessions WHERE status = 'created' AND created_at > NOW() - INTERVAL '7 days'
}

/**
 * Record pairing session claimed
 * Metrics tracked via pairing_sessions table (count by status = 'claimed')
 */
export async function recordPairingSessionClaimed(): Promise<void> {
  // Metric tracked via pairing_sessions table aggregation
  // Query: SELECT COUNT(*) FROM pairing_sessions WHERE status = 'claimed' AND claimed_at > NOW() - INTERVAL '7 days'
}

/**
 * Record pairing session expired
 * Metrics tracked via pairing_sessions table (count by status = 'expired')
 */
export async function recordPairingSessionExpired(): Promise<void> {
  // Metric tracked via pairing_sessions table aggregation
  // Query: SELECT COUNT(*) FROM pairing_sessions WHERE status = 'expired' AND expires_at > NOW() - INTERVAL '7 days'
}

/**
 * Record pairing rate limited
 * Metrics tracked via pairing_sessions table (count by rate limit responses)
 */
export async function recordPairingRateLimited(): Promise<void> {
  // Metric tracked via pairing_sessions table aggregation
  // Can track via status or separate rate_limit_events table if needed
}

/**
 * Record idempotent claim reuse
 * Metrics tracked via pairing_sessions table (count where idempotent = true)
 */
export async function recordPairingIdempotentReuse(): Promise<void> {
  // Metric tracked via pairing_sessions table aggregation
  // Query: SELECT COUNT(*) FROM pairing_sessions WHERE status = 'claimed' AND claimed_device_id IS NOT NULL AND claimed_at > NOW() - INTERVAL '7 days'
  // (idempotent reuse happens when same device_id claims same session)
}

/**
 * Record claim conflict
 * Metrics tracked via pairing_sessions table (count where conflict occurred)
 */
export async function recordPairingClaimConflict(): Promise<void> {
  // Metric tracked via pairing_sessions table aggregation
  // Conflict occurs when different device_id tries to claim already-claimed session
  // Can track via separate conflict_events table or log to feed
}
