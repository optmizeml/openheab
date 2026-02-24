/**
 * Permission audit logging.
 * Log grant/deny/revoke for compliance and incident response.
 * In production, persist to permission_audit table or logging service.
 */

export type PermissionAuditAction = 'grant' | 'deny' | 'revoke'

export interface PermissionAuditEntry {
  action: PermissionAuditAction
  userId: string
  scope: string
  threadId?: string
  connector?: string
  duration?: string
  timestamp: string
  reason?: string
}

const auditLog: PermissionAuditEntry[] = []

/**
 * Log a permission decision. Call after grant/deny/revoke in API or engine.
 * In production, also write to permission_audit table or Sentry breadcrumb.
 */
export function logPermissionAudit(entry: Omit<PermissionAuditEntry, 'timestamp'>): void {
  const full: PermissionAuditEntry = { ...entry, timestamp: new Date().toISOString() }
  auditLog.push(full)
  if (process.env.NODE_ENV !== 'test') {
    console.info('[PermissionAudit]', full.action, full.scope, full.userId.slice(0, 8))
  }
}

/**
 * Get in-memory audit log (for tests or admin). Production should query DB.
 */
export function getPermissionAuditLog(): PermissionAuditEntry[] {
  return [...auditLog]
}
