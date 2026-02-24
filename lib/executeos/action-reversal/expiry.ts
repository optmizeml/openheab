/**
 * Action Reversal Expiry Utilities
 * 
 * Canonical source of truth for undo/rollback expiration rules.
 * Ensures consistent expiration checking across all reversal operations.
 */

export interface ExpiryCheckResult {
  expired: boolean
  reason?: string
  actionAgeMinutes?: number
  undoWindowMinutes?: number
}

/**
 * Default TTL for undoable actions (in minutes)
 * - 10 minutes for irreversible/external actions (safe default)
 * - Can be overridden per-action via metadata
 */
export const DEFAULT_UNDO_TTL_MINUTES = 10

/**
 * Check if an undoable action has expired
 * 
 * @param expiresAt - ISO string or Date representing when the action expires
 * @param now - Current time (defaults to now, useful for testing)
 * @returns ExpiryCheckResult with expired status and metadata
 */
export function isUndoExpired(
  expiresAt: string | Date | null | undefined,
  now: Date = new Date()
): ExpiryCheckResult {
  // If no timestamp, treat as expired (safe default)
  if (!expiresAt) {
    return {
      expired: true,
      reason: 'Action has no expiration timestamp',
    }
  }

  const expiryDate = typeof expiresAt === 'string' ? new Date(expiresAt) : expiresAt
  
  // Validate date
  if (isNaN(expiryDate.getTime())) {
    return {
      expired: true,
      reason: 'Invalid expiration timestamp',
    }
  }

  // Use UTC-safe comparison
  const nowMs = now.getTime()
  const expiryMs = expiryDate.getTime()
  const expired = expiryMs < nowMs

  if (expired) {
    const actionAgeMinutes = Math.floor((nowMs - expiryMs) / (1000 * 60))
    return {
      expired: true,
      reason: 'Undo window has expired',
      actionAgeMinutes,
      undoWindowMinutes: DEFAULT_UNDO_TTL_MINUTES,
    }
  }

  return {
    expired: false,
  }
}

/**
 * Calculate expiration timestamp for a new undoable action
 * 
 * @param ttlMinutes - Time to live in minutes (defaults to DEFAULT_UNDO_TTL_MINUTES)
 * @param fromDate - Start date (defaults to now)
 * @returns ISO string timestamp
 */
export function calculateExpiryTimestamp(
  ttlMinutes: number = DEFAULT_UNDO_TTL_MINUTES,
  fromDate: Date = new Date()
): string {
  const expiryDate = new Date(fromDate)
  expiryDate.setMinutes(expiryDate.getMinutes() + ttlMinutes)
  return expiryDate.toISOString()
}
