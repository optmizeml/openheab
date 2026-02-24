/**
 * NETWORK PROPAGATION ENGINE — Requirement headers (single helper)
 * Apply to all reliance/authority endpoints so external systems learn required behavior.
 */

import type { WorkflowRequirementState, WorkflowRiskLevel } from './workflow-requirement-engine'

export const REQUIREMENT_HEADER_KEYS = {
  recommended: 'X-ExecutionOS-Recommended',
  required: 'X-ExecutionOS-Required',
  gateMode: 'X-ExecutionOS-Gate-Mode',
  risk: 'X-ExecutionOS-Risk',
  reasonCodes: 'X-ExecutionOS-Reason-Codes',
} as const

/**
 * Build headers from WorkflowRequirementState.
 */
export function buildRequirementHeadersFromState(state: WorkflowRequirementState): Record<string, string> {
  return {
    [REQUIREMENT_HEADER_KEYS.recommended]: state.recommended ? 'true' : 'false',
    [REQUIREMENT_HEADER_KEYS.required]: state.required ? 'true' : 'false',
    [REQUIREMENT_HEADER_KEYS.gateMode]: state.gateMode ? 'true' : 'false',
    [REQUIREMENT_HEADER_KEYS.risk]: state.risk,
    [REQUIREMENT_HEADER_KEYS.reasonCodes]: state.reasonCodes.join(','),
  }
}

/**
 * Build headers from minimal props (for endpoints that don't have full state).
 */
export function buildRequirementHeadersMinimal(props: {
  recommended?: boolean
  required?: boolean
  gateMode?: boolean
  risk?: WorkflowRiskLevel
  reasonCodes?: string[]
}): Record<string, string> {
  return {
    [REQUIREMENT_HEADER_KEYS.recommended]: (props.recommended ?? true) ? 'true' : 'false',
    [REQUIREMENT_HEADER_KEYS.required]: (props.required ?? false) ? 'true' : 'false',
    [REQUIREMENT_HEADER_KEYS.gateMode]: (props.gateMode ?? false) ? 'true' : 'false',
    [REQUIREMENT_HEADER_KEYS.risk]: props.risk ?? 'medium',
    [REQUIREMENT_HEADER_KEYS.reasonCodes]: (props.reasonCodes ?? []).join(','),
  }
}

/**
 * Apply requirement headers to a NextResponse (merge with existing headers).
 */
export function applyRequirementHeaders(
  res: Response,
  state: WorkflowRequirementState
): Response {
  const headers = new Headers(res.headers)
  const reqHeaders = buildRequirementHeadersFromState(state)
  for (const [k, v] of Object.entries(reqHeaders)) {
    headers.set(k, v)
  }
  return new Response(res.body, {
    status: res.status,
    statusText: res.statusText,
    headers,
  })
}
