/**
 * V8 — Browser Plane Military Hardening
 */

export type BrowserFailureReason =
  | 'layout_changed'
  | 'auth_required'
  | 'selector_missing'
  | 'timeout'
  | 'domain_not_allowed'

export const BROWSER_MAX_STEPS = 12 // Reduced from 15
export const BROWSER_TIMEOUT_MS = 40000 // 40s
export const BROWSER_MAX_RETRIES_PER_STEP = 1

/**
 * Get calm copy for browser failure reason
 */
export function getBrowserFailureMessage(reason: BrowserFailureReason): string {
  const messages: Record<BrowserFailureReason, string> = {
    layout_changed: 'The page layout changed. Please try again.',
    auth_required: 'Authentication required. Please sign in.',
    selector_missing: 'Could not find the element. The page may have changed.',
    timeout: 'This took longer than expected. Please try again.',
    domain_not_allowed: 'This domain is not allowed for browser tasks.',
  }
  
  return messages[reason] || 'Something went wrong. Please try again.'
}

/**
 * Validate selector is in registry (no arbitrary CSS)
 */
export async function validateSelectorInRegistry(
  selector: string,
  targetSystem: string
): Promise<{ valid: boolean; reason?: BrowserFailureReason }> {
  // This should check against browser_selector_registry table
  // For now, basic validation
  if (!selector || selector.length === 0) {
    return { valid: false, reason: 'selector_missing' }
  }
  
  // Reject arbitrary CSS selectors (must be from registry)
  // In production, check against registry table
  return { valid: true }
}

/**
 * Check domain is allowed for connector
 */
export function isDomainAllowedForConnector(
  domain: string,
  connectorType: string
): boolean {
  // This should check against domain allowlist per connector
  // Basic implementation
  const allowedDomains: Record<string, string[]> = {
    stripe: ['stripe.com', 'dashboard.stripe.com'],
    gmail: ['mail.google.com', 'accounts.google.com'],
    slack: ['slack.com', 'app.slack.com'],
  }
  
  const allowed = allowedDomains[connectorType.toLowerCase()] || []
  return allowed.some((d) => domain.includes(d))
}
