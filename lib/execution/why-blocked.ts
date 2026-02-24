/**
 * MASS LAUNCH — Why blocked resolver utility.
 * Given decision, reasonCode, guardianMode, scopes, connectionStatus, produce neutral explanation strings.
 */

export interface WhyBlockedInput {
  decision?: string | null
  reasonCode?: string | null
  guardianMode?: string | null
  scopes?: { allowedActionKeys?: string[]; allowedPlanes?: string[] } | null
  connectionStatus?: string | null
  tokenRotated?: boolean
  deviceRevoked?: boolean
  runtimeCapacity?: boolean
}

/**
 * Produce neutral explanation for why execution is blocked.
 */
export function explainWhyBlocked(input: WhyBlockedInput): string {
  const { decision, reasonCode, guardianMode, scopes, connectionStatus, tokenRotated, deviceRevoked, runtimeCapacity } = input

  if (decision === 'skipped_by_contract') {
    return 'Skipped by protocol contract. Execution not allowed under protocol safety.'
  }

  if (decision === 'blocked_guardian') {
    if (reasonCode === 'GLOBAL_DISABLED' || reasonCode === 'ORG_DISABLED' || reasonCode === 'EXECUTION_DISABLED') {
      return 'Execution paused by system safety.'
    }
    if (guardianMode === 'halted') {
      return 'Execution paused: protocol guardian is halted.'
    }
    if (guardianMode === 'unsafe') {
      return 'Execution paused: protocol guardian is unsafe.'
    }
    if (guardianMode === 'degraded') {
      return 'Execution limited: protocol guardian is degraded. Only non-destructive actions allowed.'
    }
    return 'Execution paused by protocol safety.'
  }

  if (decision === 'blocked_by_scope') {
    if (!scopes || (scopes.allowedActionKeys?.length ?? 0) === 0) {
      return 'Blocked: no execution scopes enabled. Enable scopes in execution settings.'
    }
    return 'Blocked: action not allowed by current scopes. Update scopes in execution settings.'
  }

  if (decision === 'manual_login_required') {
    if (reasonCode === 'tab_context_mismatch') {
      return 'Manual login required: page context changed. Complete login in the tab, then continue.'
    }
    return 'Manual login required. Complete login in the tab, then continue.'
  }

  if (connectionStatus === 'needs_reauth') {
    return 'Connection needs re-authentication. Reconnect the connector.'
  }

  if (tokenRotated) {
    return 'Device credential was rotated. Re-pair your device.'
  }

  if (deviceRevoked) {
    return 'Device access revoked. Re-pair required.'
  }

  if (runtimeCapacity) {
    return 'Runtime capacity limit reached. Retry in a few minutes.'
  }

  if (guardianMode === 'halted' || guardianMode === 'unsafe') {
    return `Execution paused: protocol guardian is ${guardianMode}.`
  }

  if (guardianMode === 'degraded') {
    return 'Execution limited: protocol guardian is degraded. Only non-destructive actions allowed.'
  }

  // Contract violations
  if (reasonCode === 'assumed' || reasonCode === 'must_rely' || reasonCode === 'irreversible') {
    return `Execution blocked: contract violation (${reasonCode}).`
  }

  if (reasonCode === 'budget_exceeded') {
    return 'Execution paused — rate limit reached. Check execution budgets in settings.'
  }

  if (reasonCode) {
    return `Blocked: ${reasonCode}`
  }

  return 'Execution blocked. Check execution settings and connection status.'
}
