/**
 * PUBLICATION POLICY — Safety gates for default publications
 * 
 * Ensures publications respect protocol contract truth and guardian mode.
 */

export type GuardianMode = 'normal' | 'degraded' | 'unsafe' | 'halted'
export type Provider = 'slack' | 'jira' | 'zendesk'
export type PublicationType = 'comment' | 'field_update' | 'attachment' | 'message'

export interface PublicationPolicyInput {
  guardianMode: GuardianMode
  provider: Provider
  publicationType: PublicationType
  finality: 'soft' | 'firm' | 'irreversible'
  canonical: boolean
  reliance?: 'advisory' | 'safe_to_rely' | 'must_rely'
}

export interface PublicationPolicyResult {
  allowed: boolean
  reason?: string
}

/**
 * Check if publication is allowed based on policy.
 * 
 * Rules:
 * - OperationalState.canonical === true (required)
 * - finality === irreversible OR reliance === must_rely (for default publications)
 * - Guardian mode normal OR degraded (degraded allows non-destructive only)
 * - If guardian degraded: only allow Slack message and Jira comment, never Zendesk ticket close or transitions
 */
export function isPublicationAllowed(
  input: PublicationPolicyInput
): PublicationPolicyResult {
  const { guardianMode, provider, publicationType, finality, canonical, reliance } = input

  // Never allow when guardian unsafe/halted
  if (guardianMode === 'unsafe' || guardianMode === 'halted') {
    return { allowed: false, reason: 'guardian_blocked' }
  }

  // Require canonical
  if (!canonical) {
    return { allowed: false, reason: 'not_canonical' }
  }

  // PHASE 3: Default publications for firm+ canonical settlements
  // OR if reliance === must_rely (even if soft)
  if (finality === 'soft' && reliance !== 'must_rely') {
    return { allowed: false, reason: 'insufficient_finality' }
  }

  // If degraded, only allow non-destructive actions
  if (guardianMode === 'degraded') {
    const nonDestructiveTypes: PublicationType[] = ['comment', 'message']
    if (!nonDestructiveTypes.includes(publicationType)) {
      return { allowed: false, reason: 'guardian_degraded_destructive_blocked' }
    }

    // In degraded mode, only allow Slack messages and Jira comments
    if (provider === 'zendesk') {
      return { allowed: false, reason: 'guardian_degraded_zendesk_blocked' }
    }

    // Allow Slack message and Jira comment in degraded mode
    if (provider === 'slack' && publicationType === 'message') {
      return { allowed: true }
    }
    if (provider === 'jira' && publicationType === 'comment') {
      return { allowed: true }
    }

    return { allowed: false, reason: 'guardian_degraded' }
  }

  // Normal mode: all allowed (subject to finality/canonical checks above)
  return { allowed: true }
}
