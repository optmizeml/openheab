/**
 * Beta Strict Mode
 * 
 * Enhanced safety for closed beta.
 * Controlled via BETA_STRICT environment variable.
 */

export function isBetaStrictMode(): boolean {
  return process.env.BETA_STRICT === '1'
}

export function getExecuteConfidenceThreshold(): number {
  return isBetaStrictMode() ? 0.95 : 0.90
}

export function requiresConfirmationChip(action: string): boolean {
  if (!isBetaStrictMode()) {
    return false // Use normal approval rules
  }
  // In beta strict, require confirmation for any external action
  const externalActions = ['send_email', 'send_sms', 'send_message', 'create_event', 'update_calendar', 'browser_action']
  return externalActions.some(a => action.includes(a))
}

export function getMaxActionsPerDay(userId: string, isNewUser: boolean): number {
  // This would integrate with user settings
  // For now, return a default
  const base = 100 // Default max actions per day
  if (isBetaStrictMode() && isNewUser) {
    return Math.floor(base * 0.5) // 50% reduction for new users
  }
  return base
}

function isExternalAction(action: string): boolean {
  const externalActions = ['send', 'create', 'update', 'delete', 'post', 'message']
  return externalActions.some(a => action.toLowerCase().includes(a))
}
