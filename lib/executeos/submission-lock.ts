/**
 * Submission Lock: Prevents double-submit and manages submission lifecycle.
 * 
 * When submit starts:
 * - set submitLock = true
 * - store submissionId = uuid
 * - store submittedAt = now
 * 
 * Unlock only when:
 * - first execution event arrives OR
 * - 15s timeout triggers recovery UI OR
 * - user cancels
 * 
 * Retries must reuse the same submissionId until a runId exists.
 */

export interface SubmissionLock {
  /** Is submission currently locked? */
  locked: boolean
  /** Unique ID for this submission attempt */
  submissionId: string | null
  /** Timestamp when submit was called */
  submittedAt: number | null
  /** Has the first execution event arrived? */
  firstEventReceived: boolean
  /** RunId if available (unlocks submission) */
  runId: string | null
}

export function createSubmissionLock(): SubmissionLock {
  return {
    locked: false,
    submissionId: null,
    submittedAt: null,
    firstEventReceived: false,
    runId: null,
  }
}

/**
 * Lock submission (called when user clicks submit)
 */
export function lockSubmission(lock: SubmissionLock): SubmissionLock {
  if (lock.locked) {
    // Already locked - return existing lock
    return lock
  }

  return {
    locked: true,
    submissionId: lock.submissionId || `sub_${Date.now()}_${Math.random().toString(36).slice(2)}`,
    submittedAt: Date.now(),
    firstEventReceived: false,
    runId: lock.runId, // Preserve runId if it exists
  }
}

/**
 * Unlock submission (called when first execution event arrives or user cancels)
 */
export function unlockSubmission(lock: SubmissionLock): SubmissionLock {
  return {
    ...lock,
    locked: false,
  }
}

/**
 * Mark that first execution event has been received
 */
export function markFirstEventReceived(lock: SubmissionLock, runId?: string | null): SubmissionLock {
  return {
    ...lock,
    firstEventReceived: true,
    runId: runId ?? lock.runId,
  }
}

/**
 * Check if submission should be unlocked (first event received or timeout)
 */
export function shouldUnlock(lock: SubmissionLock, now: number, timeoutMs: number = 15000): boolean {
  if (!lock.locked) return false
  if (lock.firstEventReceived) return true
  if (lock.submittedAt && now - lock.submittedAt > timeoutMs) return true
  return false
}

/**
 * Check if submission is locked (prevents double-submit)
 */
export function isLocked(lock: SubmissionLock): boolean {
  return lock.locked && !lock.firstEventReceived
}
