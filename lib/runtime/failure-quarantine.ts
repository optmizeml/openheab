/**
 * Failure quarantine queue: track recent execution failures for backoff and alerting.
 * Does not modify routeExecutionPlan, Guardian, or execution paths.
 */

export interface QuarantineEntry {
  organizationId: string
  subjectType: string
  reason: string
  at: number
}

const MAX_ENTRIES = 1000
const entries: QuarantineEntry[] = []

export function addToQuarantine(organizationId: string, subjectType: string, reason: string): void {
  entries.unshift({
    organizationId,
    subjectType,
    reason,
    at: Date.now(),
  })
  if (entries.length > MAX_ENTRIES) entries.pop()
}

export function getQuarantineCount(organizationId: string, sinceMs: number): number {
  const since = Date.now() - sinceMs
  return entries.filter((e) => e.organizationId === organizationId && e.at >= since).length
}

export function isQuarantined(organizationId: string, subjectType: string, windowMs: number): boolean {
  const since = Date.now() - windowMs
  return entries.some(
    (e) => e.organizationId === organizationId && e.subjectType === subjectType && e.at >= since
  )
}
