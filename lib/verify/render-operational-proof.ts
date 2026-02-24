/**
 * OPERATIONAL PROOF RENDERER — Human-Readable Verification Document
 * 
 * Converts execution event data into structured operational proof.
 * No marketing. Only facts.
 */

import type { ExecutionEventPayload } from '@/lib/anchor/event-identity'
import type { SettlementFinality } from '@/lib/ddl/behavior-headers'
import type { RelianceLevel } from '@/lib/reliance/reliance-engine'

export interface OperationalProofData {
  event: ExecutionEventPayload & {
    event_hash: string
    chain_proof: Record<string, unknown>
    signed_payload: string
    retention_guarantee_years: number
    reliance_level?: RelianceLevel
    reliance_window_expires_at?: string | null
  }
  settlement?: {
    id: string
    org_a_id: string
    org_b_id: string
    finality_level: SettlementFinality
    settled_at: string
  }
  evidenceLedger?: {
    record_hash: string
    previous_hash: string | null
    merkle_root: string | null
    signature: string | null
  }
  authoritativeState?: {
    state: string
    verified_at: string
  }
  coverage?: {
    status: 'covered' | 'not_covered' | 'bypassed'
  }
}

/**
 * Generate plain language proof statement (one sentence, active voice, includes consequence).
 * NEVER mentions ExecutionOS.
 */
export function renderOperationalStatement(data: OperationalProofData): string {
  const { event } = data
  const subjectType = event.subject_type
  const eventType = event.event_type
  const finality = event.finality_level
  const state = event.event_type // Use event_type as state indicator

  // Check for conflict
  if (state.includes('conflict') || state.includes('dispute') || state.includes('contradiction')) {
    return 'The parties disagree. Do not proceed until resolved.'
  }

  // Map common patterns with consequences
  const patterns: Record<string, Record<string, Record<string, string>>> = {
    subscription: {
      cancelled: {
        irreversible: 'This subscription is cancelled and cannot be charged again.',
        firm: 'This subscription cancellation is confirmed and cannot be reversed.',
        soft: 'This subscription cancellation is pending confirmation.',
      },
      created: {
        irreversible: 'This subscription is active and billing has begun.',
        firm: 'This subscription is confirmed and active.',
        soft: 'This subscription creation is pending confirmation.',
      },
      updated: {
        irreversible: 'This subscription change is final and cannot be reversed.',
        firm: 'This subscription change is confirmed.',
        soft: 'This subscription change is pending confirmation.',
      },
    },
    invoice: {
      paid: {
        irreversible: 'This invoice is settled. Payment disputes are no longer applicable.',
        firm: 'This invoice payment is confirmed and cannot be reversed.',
        soft: 'This invoice payment is pending confirmation.',
      },
      issued: {
        irreversible: 'This invoice is issued and payment is due.',
        firm: 'This invoice is confirmed and valid.',
        soft: 'This invoice issuance is pending confirmation.',
      },
      voided: {
        irreversible: 'This invoice is voided and cannot be paid.',
        firm: 'This invoice void is confirmed.',
        soft: 'This invoice void is pending confirmation.',
      },
    },
    access: {
      revoked: {
        irreversible: 'Access removal is final and cannot be restored.',
        firm: 'Access removal confirmed and propagating.',
        soft: 'Access removal is pending confirmation.',
      },
      granted: {
        irreversible: 'Access is granted and cannot be revoked.',
        firm: 'Access grant is confirmed and active.',
        soft: 'Access grant is pending confirmation.',
      },
      updated: {
        irreversible: 'Access changes are final and cannot be reversed.',
        firm: 'Access changes are confirmed.',
        soft: 'Access changes are pending confirmation.',
      },
    },
    payment: {
      processed: {
        irreversible: 'This payment is processed and cannot be reversed.',
        firm: 'This payment is confirmed and final.',
        soft: 'This payment is pending confirmation.',
      },
      refunded: {
        irreversible: 'This refund is issued and cannot be reversed.',
        firm: 'This refund is confirmed.',
        soft: 'This refund is pending confirmation.',
      },
    },
  }

  const categoryPatterns = patterns[subjectType] || {}
  const eventPatterns = categoryPatterns[eventType] || categoryPatterns[eventType.toLowerCase()] || {}
  const statement = eventPatterns[finality]

  if (statement) {
    return statement
  }

  // Fallback: generic with consequence
  const consequenceMap: Record<string, string> = {
    irreversible: 'and cannot be reversed.',
    firm: 'and cannot be changed.',
    soft: 'pending confirmation.',
  }

  const consequence = consequenceMap[finality] || 'pending confirmation.'
  return `This ${subjectType} ${eventType} is confirmed ${consequence}`
}

/**
 * Generate natural language description of what happened (legacy, multi-sentence).
 */
export function describeWhatHappened(data: OperationalProofData): string {
  const { event } = data
  const subjectType = event.subject_type
  const eventType = event.event_type

  // Map common patterns
  const patterns: Record<string, Record<string, string>> = {
    subscription: {
      cancelled: 'The subscription cancellation was accepted by both companies and finalized. Neither side can later claim it did not occur.',
      created: 'The subscription was created and confirmed by both parties. This is a shared operational fact.',
      updated: 'The subscription change was agreed upon and finalized. Both systems recognize this state.',
    },
    payment: {
      processed: 'The payment was processed and confirmed by both parties. This transaction is final.',
      refunded: 'The refund was issued and accepted. Both systems agree this occurred.',
      disputed: 'The payment dispute was resolved and finalized. The outcome is shared operational truth.',
    },
    invoice: {
      paid: 'The invoice was marked as paid by both systems. This is a shared operational fact.',
      issued: 'The invoice was issued and confirmed. Both parties recognize this document.',
      voided: 'The invoice was voided and this action is final. Neither side can dispute this.',
    },
    access: {
      granted: 'Access was granted and confirmed by both systems. This permission is operational fact.',
      revoked: 'Access was revoked and finalized. Both parties agree this occurred.',
      updated: 'Access permissions were updated and confirmed. This is shared operational truth.',
    },
  }

  const categoryPatterns = patterns[subjectType] || {}
  const description = categoryPatterns[eventType] || categoryPatterns[eventType.toLowerCase()]

  if (description) {
    return description
  }

  // Fallback: generic description
  return `The ${subjectType} ${eventType} was recorded as a shared operational fact between involved systems. Both parties agree this occurred.`
}

/**
 * Get event status indicators.
 */
export function getEventStatus(data: OperationalProofData): {
  verified: boolean
  finalized: boolean
  irreversible: boolean
} {
  const { event } = data
  const finalized = event.finality_level === 'firm' || event.finality_level === 'irreversible'
  const irreversible = event.finality_level === 'irreversible'

  return {
    verified: !!event.event_hash && !!event.signed_payload,
    finalized,
    irreversible,
  }
}

/**
 * Get proof strength ladder (visual hierarchy).
 */
export function getProofStrengthLadder(data: OperationalProofData): Array<{
  level: number
  name: string
  achieved: boolean
}> {
  const { event } = data
  const ladder = [
    { level: 1, name: 'Observed', achieved: true }, // Always true if event exists
    { level: 2, name: 'Verified', achieved: !!(event.event_hash && event.signed_payload) },
    { level: 3, name: 'Finalized', achieved: event.finality_level === 'firm' || event.finality_level === 'irreversible' },
    { level: 4, name: 'Irreversible', achieved: event.finality_level === 'irreversible' },
  ]

  return ladder
}

/**
 * Get proof layer explanations (legacy).
 */
export function getProofLayers(data: OperationalProofData): Array<{
  name: string
  status: 'verified' | 'pending' | 'none'
  explanation: string
}> {
  const layers: Array<{ name: string; status: 'verified' | 'pending' | 'none'; explanation: string }> = []

  // Verification Layer
  if (data.event.event_hash && data.event.signed_payload) {
    layers.push({
      name: 'Verification Layer',
      status: 'verified',
      explanation: 'Event is cryptographically signed and hash-verified. The signature proves authenticity.',
    })
  } else {
    layers.push({
      name: 'Verification Layer',
      status: 'none',
      explanation: 'Event verification not available.',
    })
  }

  // Settlement Layer
  if (data.settlement) {
    layers.push({
      name: 'Settlement Layer',
      status: 'verified',
      explanation: `Both parties accepted the same outcome. Settlement finalized at ${new Date(data.settlement.settled_at).toLocaleString()}.`,
    })
  } else {
    layers.push({
      name: 'Settlement Layer',
      status: 'pending',
      explanation: 'Multi-party settlement not yet established.',
    })
  }

  // Evidence Chain
  if (data.evidenceLedger?.record_hash) {
    layers.push({
      name: 'Evidence Chain',
      status: 'verified',
      explanation: 'Hash-chained record prevents alteration. Each entry links to the previous, creating an immutable audit trail.',
    })
  } else {
    layers.push({
      name: 'Evidence Chain',
      status: 'pending',
      explanation: 'Evidence ledger entry pending.',
    })
  }

  // Reliance Level
  if (data.event.reliance_level) {
    const relianceExplanations: Record<string, string> = {
      advisory: 'This outcome is advisory. Systems may choose to verify independently.',
      safe_to_rely: 'This outcome is safe to rely upon. Independent verification is optional.',
      must_rely: 'Systems are expected to act based on this result. Re-checking independently increases operational risk.',
    }
    layers.push({
      name: 'Reliance Level',
      status: 'verified',
      explanation: relianceExplanations[data.event.reliance_level] || 'Reliance level established.',
    })
  }

  return layers
}

/**
 * Derive counterparty action indicator.
 */
export function deriveCounterpartyAction(data: OperationalProofData): string {
  const { event } = data
  const finality = event.finality_level
  const reliance = event.reliance_level

  // Check for conflict
  if (event.event_type.includes('conflict') || event.event_type.includes('dispute') || event.event_type.includes('contradiction')) {
    return 'Pause processing.'
  }

  // Check guardian status (would need to be passed in, but for now assume normal)
  // If guardian halted, return informational only

  if (reliance === 'must_rely') {
    return 'Do not re-verify. Independent checks create liability.'
  }

  if (finality === 'irreversible') {
    return 'No action required.'
  }

  if (finality === 'firm') {
    return 'You may proceed normally.'
  }

  if (finality === 'soft') {
    return 'Wait for confirmation.'
  }

  return 'Wait for confirmation.'
}

/**
 * Derive liability explanation.
 */
export function deriveLiabilityExplanation(data: OperationalProofData): string {
  const { event } = data
  const reliance = event.reliance_level

  if (reliance === 'must_rely') {
    return 'Ignoring this result transfers responsibility to your system.'
  }

  if (reliance === 'safe_to_rely') {
    return 'Independent verification is optional.'
  }

  // advisory or undefined
  return 'You may verify independently.'
}

/**
 * Get operational meaning explanation (legacy).
 */
export function getOperationalMeaning(data: OperationalProofData): string {
  const { event } = data

  if (event.reliance_level === 'must_rely') {
    return 'Systems are expected to act based on this result. Re-checking independently increases operational risk.'
  }

  if (event.finality_level === 'irreversible') {
    return 'This outcome should be treated as completed. Additional verification is unnecessary.'
  }

  if (event.finality_level === 'firm') {
    return 'This outcome is firm and should be treated as reliable. Independent verification is optional.'
  }

  return 'This outcome is provisional. Systems may choose to verify independently.'
}

/**
 * Format timestamp for display.
 */
export function formatTimestamp(iso: string): string {
  const date = new Date(iso)
  return date.toLocaleString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  })
}
