/**
 * V5.1 — Domain allowlist per target_system. Browser tasks only run on allowed domains.
 */

export const BROWSER_STEP_LIMIT_MAX = 12 // V8: Reduced from 15

const DOMAIN_ALLOWLIST: Record<string, string[]> = {
  stripe: ['stripe.com', 'dashboard.stripe.com', 'connect.stripe.com'],
  jira: ['atlassian.net', 'jira.', '*.atlassian.net'],
  slack: ['slack.com', 'app.slack.com'],
  gmail: ['mail.google.com', 'accounts.google.com'],
  zendesk: ['zendesk.com', '*.zendesk.com'],
  github: ['github.com', 'github.com/login', 'api.github.com'],
  browser: ['*'], // generic fallback; restrict in production
}

/**
 * Check if a target_system is allowed and optionally if domain is in its allowlist.
 */
export function isDomainAllowedForSystem(targetSystem: string, domain?: string): boolean {
  const allowed = DOMAIN_ALLOWLIST[targetSystem.toLowerCase()]
  if (!allowed) return false
  if (!domain) return true
  const d = domain.toLowerCase().replace(/^https?:\/\//, '').split('/')[0]
  return allowed.some((pattern) => {
    if (pattern === '*') return true
    const p = pattern.replace(/^\*\./, '')
    return d === p || d.endsWith('.' + p)
  })
}

export function getAllowedSystems(): string[] {
  return Object.keys(DOMAIN_ALLOWLIST)
}
