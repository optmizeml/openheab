/**
 * V12 — Calm Failure Layer
 * Replaces all raw system errors with calm, user-friendly messages
 * Users must feel protected, not blocked
 */

export interface CalmFailureMessage {
  message: string
  userFacing: boolean
  requiresAction: boolean
}

/**
 * Convert raw error to calm failure message
 */
export function toCalmFailure(error: unknown, context?: { action?: string; system?: string }): CalmFailureMessage {
  const errorMessage = error instanceof Error ? error.message : String(error)
  const normalizedError = errorMessage.toLowerCase()

  // Layout drift / selector failures → calm message
  if (
    normalizedError.includes('layout') ||
    normalizedError.includes('selector') ||
    normalizedError.includes('element not found') ||
    normalizedError.includes('timeout')
  ) {
    return {
      message: "I stopped because something changed. I didn't continue to keep it safe.",
      userFacing: true,
      requiresAction: false,
    }
  }

  // Network / connection errors → calm message
  if (
    normalizedError.includes('network') ||
    normalizedError.includes('connection') ||
    normalizedError.includes('timeout') ||
    normalizedError.includes('fetch failed')
  ) {
    return {
      message: "I couldn't reach the system. Please check your connection and try again.",
      userFacing: true,
      requiresAction: true,
    }
  }

  // Authentication errors → calm message
  if (
    normalizedError.includes('auth') ||
    normalizedError.includes('unauthorized') ||
    normalizedError.includes('login') ||
    normalizedError.includes('session')
  ) {
    return {
      message: 'I need access to continue. Please connect this system.',
      userFacing: true,
      requiresAction: true,
    }
  }

  // Rate limit errors → calm message
  if (
    normalizedError.includes('rate limit') ||
    normalizedError.includes('too many requests') ||
    normalizedError.includes('429')
  ) {
    return {
      message: "Processing is delayed. I'll handle this shortly.",
      userFacing: true,
      requiresAction: false,
    }
  }

  // Validation errors → calm message
  if (
    normalizedError.includes('validation') ||
    normalizedError.includes('invalid') ||
    normalizedError.includes('required')
  ) {
    return {
      message: "I need a bit more information to do this safely.",
      userFacing: true,
      requiresAction: true,
    }
  }

  // Generic fallback → calm message
  return {
    message: "I stopped because something changed. I didn't continue to keep it safe.",
    userFacing: true,
    requiresAction: false,
  }
}

/**
 * Never expose technical error details
 */
export function sanitizeErrorForUser(error: unknown): string {
  const calmFailure = toCalmFailure(error)
  return calmFailure.message
}

/**
 * Check if error should be logged internally (not shown to user)
 */
export function shouldLogInternally(error: unknown): boolean {
  const errorMessage = error instanceof Error ? error.message : String(error)
  const normalizedError = errorMessage.toLowerCase()

  // Always log internally for debugging
  return true
}
