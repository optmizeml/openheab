/**
 * PROTOCOL — Route Classification Assertion
 * 
 * Each route must declare its classification to enable proper lint enforcement.
 */

export type RouteClassification =
  | 'EXTERNAL_PROTOCOL' // Protocol truth surface - MUST return OperationalState only
  | 'INTERNAL_UI' // Internal UI routes - may return non-OperationalState but must be auth-protected and privacy-safe
  | 'EVIDENCE_INFRA' // Evidence infrastructure - may return proof documents (receipts, audit logs, verification)
  | 'INTERNAL_CONTROL' // Internal control surfaces (sidecar, connectors) - auth/device-token protected, no decision objects

/**
 * Declare route classification.
 * 
 * Usage in route.ts:
 * ```ts
 * export const ROUTE_CLASS: RouteClassification = 'EXTERNAL_PROTOCOL'
 * ```
 */
export function assertRouteClassification(
  classification: RouteClassification,
  filePath: string
): RouteClassification {
  // Runtime validation (for development)
  if (process.env.NODE_ENV === 'development') {
    const valid: RouteClassification[] = [
      'EXTERNAL_PROTOCOL',
      'INTERNAL_UI',
      'EVIDENCE_INFRA',
      'INTERNAL_CONTROL',
    ]
    if (!valid.includes(classification)) {
      throw new Error(
        `Invalid route classification: ${classification} in ${filePath}. Must be one of: ${valid.join(', ')}`
      )
    }
  }
  return classification
}

/**
 * Get default classification based on path patterns.
 */
export function inferRouteClassification(filePath: string): RouteClassification {
  // Evidence infrastructure
  if (
    filePath.includes('/api/verify/') ||
    filePath.includes('/api/audit/') ||
    filePath.includes('/api/enrollment/') ||
    filePath.includes('/api/origination/')
  ) {
    return 'EVIDENCE_INFRA'
  }

  // Internal UI (org-scoped)
  if (filePath.includes('/api/org/') || filePath.includes('/api/internal/')) {
    return 'INTERNAL_UI'
  }

  // Internal control (sidecar, connectors)
  if (filePath.includes('/api/sidecar/') || filePath.includes('/api/connectors/')) {
    return 'INTERNAL_CONTROL'
  }

  // Default: external protocol (strictest)
  return 'EXTERNAL_PROTOCOL'
}
