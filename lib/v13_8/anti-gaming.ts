/**
 * V13.8 — Anti-gaming: drop botlike or abusive events. Best-effort.
 */

const MAX_VIEWS_PER_PACK_PER_IP_PER_HOUR = 20
const HOUR_MS = 60 * 60 * 1000

const viewCounts = new Map<string, { count: number; resetAt: number }>()

function viewKey(ip: string, packCode: string): string {
  return `v:${ip}:${packCode}`
}

/**
 * If userAgent missing and eventType is viewed => do not count (likely bot).
 * If > 20 views from same IP per hour for same pack => drop extra views.
 */
export function shouldCountEvent(
  ip: string,
  userAgent: string | null,
  eventType: string,
  packCode: string
): boolean {
  if (eventType === 'viewed') {
    if (!userAgent || userAgent.trim().length === 0) return false
    const key = viewKey(ip, packCode)
    const now = Date.now()
    const entry = viewCounts.get(key)
    if (!entry || entry.resetAt < now) {
      viewCounts.set(key, { count: 1, resetAt: now + HOUR_MS })
      return true
    }
    if (entry.count >= MAX_VIEWS_PER_PACK_PER_IP_PER_HOUR) return false
    entry.count++
    viewCounts.set(key, entry)
  }
  return true
}
