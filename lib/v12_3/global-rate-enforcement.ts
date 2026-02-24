/**
 * V12.3 — Global Rate Enforcement
 * Hard limits: per-org 10/min, per-IP 20/min, 15 queued max.
 */

const RATE_WINDOW_MS = 60 * 1000 // 1 minute
const MAX_COMMANDS_PER_ORG_PER_MIN = 10
const MAX_COMMANDS_PER_IP_PER_MIN = 20

const orgCounts = new Map<string, { count: number; resetAt: number }>()
const ipCounts = new Map<string, { count: number; resetAt: number }>()

export const RATE_LIMIT_MESSAGE = "Processing is delayed. I'll handle this shortly."

function getClientIP(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')
  const realIP = request.headers.get('x-real-ip')
  return forwarded?.split(',')[0]?.trim() || realIP || 'unknown'
}

/**
 * Check per-org command rate (10/min).
 */
export function checkOrgCommandRate(organizationId: string): { allowed: boolean; message?: string } {
  const now = Date.now()
  const entry = orgCounts.get(organizationId)

  if (!entry || entry.resetAt < now) {
    orgCounts.set(organizationId, { count: 1, resetAt: now + RATE_WINDOW_MS })
    return { allowed: true }
  }

  if (entry.count >= MAX_COMMANDS_PER_ORG_PER_MIN) {
    return { allowed: false, message: RATE_LIMIT_MESSAGE }
  }

  entry.count++
  orgCounts.set(organizationId, entry)
  return { allowed: true }
}

/**
 * Check per-IP command rate (20/min). No hard 429 unless malicious.
 */
export function checkIPCommandRate(request: Request): { allowed: boolean; message?: string } {
  const ip = getClientIP(request)
  const now = Date.now()
  const entry = ipCounts.get(ip)

  if (!entry || entry.resetAt < now) {
    ipCounts.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS })
    return { allowed: true }
  }

  if (entry.count >= MAX_COMMANDS_PER_IP_PER_MIN) {
    return { allowed: false, message: RATE_LIMIT_MESSAGE }
  }

  entry.count++
  ipCounts.set(ip, entry)
  return { allowed: true }
}

/**
 * Combined check for command route. Returns calm message if over limit.
 */
export function checkGlobalCommandRate(
  request: Request,
  organizationId: string
): { allowed: boolean; message?: string } {
  const ipCheck = checkIPCommandRate(request)
  if (!ipCheck.allowed) return ipCheck

  const orgCheck = checkOrgCommandRate(organizationId)
  if (!orgCheck.allowed) return orgCheck

  return { allowed: true }
}
