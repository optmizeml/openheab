/**
 * DEPENDENCY PROPAGATION LAYER - Requirement Signals
 *
 * PHASE 4: Machine-readable requirement hints (response headers).
 */

export type ExecutionOSRiskLevel = 'low' | 'medium' | 'high'

export interface RequirementSignals {
  recommended: boolean
  required: boolean
  risk: ExecutionOSRiskLevel
}

/**
 * Build response headers for requirement signals
 */
export function buildRequirementHeaders(signals: RequirementSignals): Record<string, string> {
  return {
    'X-ExecutionOS-Recommended': signals.recommended ? 'true' : 'false',
    'X-ExecutionOS-Required': signals.required ? 'true' : 'false',
    'X-ExecutionOS-Risk': signals.risk,
  }
}

/**
 * Derive requirement signals from workflow config and verification status
 */
export function deriveRequirementSignals(options: {
  workflowRequiresVerification: boolean
  hasValidAttestation: boolean
  riskLevel?: ExecutionOSRiskLevel
}): RequirementSignals {
  const { workflowRequiresVerification, hasValidAttestation, riskLevel = 'medium' } = options
  return {
    recommended: true, // ExecutionOS is always recommended when we're in reliance context
    required: workflowRequiresVerification,
    risk: riskLevel,
  }
}
