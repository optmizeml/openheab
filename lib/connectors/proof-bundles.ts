/**
 * PHASE 6: Connector Framework & Reliability
 * 
 * Enhanced Proof Bundles for Connector Actions
 * 
 * Generates comprehensive proof bundles for connector actions with
 * verifiable anchors, dry-run comparisons, and audit trails.
 */

import { ConnectorProof } from './types'
import { DryRunPreview, comparePreviewWithResult } from './capability-contracts'
import { ConnectorHealthCheck } from './connector-health'

export type { DryRunPreview } from './capability-contracts'
export type { ConnectorHealthCheck } from './connector-health'

export interface EnhancedConnectorProof {
  // Standard proof
  actionId: string
  timestamp: string
  action: string
  payload: any
  result: any
  externalId?: string
  externalLink?: string
  screenshot?: string

  // Enhanced fields (PHASE 6)
  connectorId: string
  connectorType: string
  accountId?: string
  accountName?: string
  dryRunPreview?: DryRunPreview
  previewComparison?: {
    matches: boolean
    differences: Array<{ field: string; expected: any; actual: any }>
  }
  healthCheck?: ConnectorHealthCheck
  tokenInfo?: {
    refreshed: boolean
    refreshTimestamp?: string
  }
  rateLimitInfo?: {
    remaining: number
    resetAt?: string
  }
  verifiableAnchors: Array<{
    type: 'id' | 'link' | 'hash' | 'timestamp' | 'screenshot' | 'api_response'
    label: string
    value: string
  }>
  auditTrail: Array<{
    timestamp: string
    event: string
    details?: any
  }>
}

/**
 * Generate enhanced proof bundle for connector action
 */
export function generateEnhancedProofBundle(
  proof: ConnectorProof,
  options: {
    connectorId: string
    connectorType: string
    accountId?: string
    accountName?: string
    dryRunPreview?: DryRunPreview
    healthCheck?: ConnectorHealthCheck
    tokenRefreshed?: boolean
    rateLimitInfo?: { remaining: number; resetAt?: string }
  }
): EnhancedConnectorProof {
  const enhancedProof: EnhancedConnectorProof = {
    ...proof,
    connectorId: options.connectorId,
    connectorType: options.connectorType,
    accountId: options.accountId,
    accountName: options.accountName,
    dryRunPreview: options.dryRunPreview,
    healthCheck: options.healthCheck,
    tokenInfo: options.tokenRefreshed
      ? {
          refreshed: true,
          refreshTimestamp: new Date().toISOString(),
        }
      : undefined,
    rateLimitInfo: options.rateLimitInfo,
    verifiableAnchors: generateVerifiableAnchors(proof, options),
    auditTrail: generateAuditTrail(proof, options),
  }

  // Compare with dry-run preview if available
  if (options.dryRunPreview && proof.result) {
    enhancedProof.previewComparison = comparePreviewWithResult(
      options.dryRunPreview,
      proof.result,
      proof
    )
  }

  return enhancedProof
}

/**
 * Generate verifiable anchors for proof bundle
 */
function generateVerifiableAnchors(
  proof: ConnectorProof,
  options: {
    connectorId: string
    connectorType: string
    accountId?: string
    externalLink?: string
    screenshot?: string
  }
): EnhancedConnectorProof['verifiableAnchors'] {
  const anchors: EnhancedConnectorProof['verifiableAnchors'] = []

  // Timestamp anchor
  anchors.push({
    type: 'timestamp',
    label: 'Action Timestamp',
    value: proof.timestamp,
  })

  // Action ID anchor
  anchors.push({
    type: 'id',
    label: 'Action ID',
    value: proof.actionId,
  })

  // External ID anchor (if available)
  if (proof.externalId) {
    anchors.push({
      type: 'id',
      label: 'External System ID',
      value: proof.externalId,
    })
  }

  // External link anchor (if available)
  if (proof.externalLink || options.externalLink) {
    anchors.push({
      type: 'link',
      label: 'External Resource Link',
      value: proof.externalLink || options.externalLink!,
    })
  }

  // Screenshot anchor (if available)
  if (proof.screenshot || options.screenshot) {
    const screenshotHash = hashContent(proof.screenshot || options.screenshot!)
    anchors.push({
      type: 'screenshot',
      label: 'Screenshot Hash',
      value: screenshotHash,
    })
  }

  // Connector anchor
  anchors.push({
    type: 'id',
    label: 'Connector ID',
    value: options.connectorId,
  })

  // Account anchor (if multi-account)
  if (options.accountId) {
    anchors.push({
      type: 'id',
      label: 'Account ID',
      value: options.accountId,
    })
  }

  // Payload hash anchor
  const payloadHash = hashContent(JSON.stringify(proof.payload))
  anchors.push({
    type: 'hash',
    label: 'Payload Hash',
    value: payloadHash,
  })

  // Result hash anchor
  const resultHash = hashContent(JSON.stringify(proof.result))
  anchors.push({
    type: 'hash',
    label: 'Result Hash',
    value: resultHash,
  })

  return anchors
}

/**
 * Generate audit trail for proof bundle
 */
function generateAuditTrail(
  proof: ConnectorProof,
  options: {
    connectorId: string
    connectorType: string
    healthCheck?: ConnectorHealthCheck
    tokenRefreshed?: boolean
  }
): EnhancedConnectorProof['auditTrail'] {
  const trail: EnhancedConnectorProof['auditTrail'] = []

  // Health check event
  if (options.healthCheck) {
    trail.push({
      timestamp: options.healthCheck.lastCheck,
      event: options.healthCheck.healthy ? 'Health check passed' : 'Health check failed',
      details: {
        status: options.healthCheck.status,
        error: options.healthCheck.error,
        autoRepaired: options.healthCheck.autoRepaired,
      },
    })
  }

  // Token refresh event
  if (options.tokenRefreshed) {
    trail.push({
      timestamp: new Date().toISOString(),
      event: 'Token refreshed',
      details: {
        connectorId: options.connectorId,
      },
    })
  }

  // Action execution event
  trail.push({
    timestamp: proof.timestamp,
    event: 'Action executed',
    details: {
      action: proof.action,
      connectorId: options.connectorId,
      connectorType: options.connectorType,
      success: !proof.error,
      error: proof.error,
    },
  })

  return trail
}

/**
 * Hash content for verifiable anchors
 */
function hashContent(content: string): string {
  // Simple hash for demonstration
  // In production, use a proper cryptographic hash (SHA-256)
  let hash = 0
  for (let i = 0; i < content.length; i++) {
    const char = content.charCodeAt(i)
    hash = ((hash << 5) - hash) + char
    hash |= 0 // Convert to 32bit integer
  }
  return hash.toString(36)
}

/**
 * Verify proof bundle integrity
 */
export function verifyProofBundleIntegrity(proof: EnhancedConnectorProof): {
  valid: boolean
  issues: string[]
} {
  const issues: string[] = []

  // Check required fields
  if (!proof.actionId) {
    issues.push('Missing action ID')
  }
  if (!proof.timestamp) {
    issues.push('Missing timestamp')
  }
  if (!proof.action) {
    issues.push('Missing action')
  }
  if (!proof.payload) {
    issues.push('Missing payload')
  }
  if (!proof.result) {
    issues.push('Missing result')
  }

  // Check verifiable anchors
  if (!proof.verifiableAnchors || proof.verifiableAnchors.length === 0) {
    issues.push('Missing verifiable anchors')
  }

  // Check audit trail
  if (!proof.auditTrail || proof.auditTrail.length === 0) {
    issues.push('Missing audit trail')
  }

  // Verify hash consistency
  const payloadHash = hashContent(JSON.stringify(proof.payload))
  const payloadAnchor = proof.verifiableAnchors.find(a => a.label === 'Payload Hash')
  if (payloadAnchor && payloadAnchor.value !== payloadHash) {
    issues.push('Payload hash mismatch')
  }

  const resultHash = hashContent(JSON.stringify(proof.result))
  const resultAnchor = proof.verifiableAnchors.find(a => a.label === 'Result Hash')
  if (resultAnchor && resultAnchor.value !== resultHash) {
    issues.push('Result hash mismatch')
  }

  return {
    valid: issues.length === 0,
    issues,
  }
}
