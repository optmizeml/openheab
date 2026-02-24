/**
 * Protocol Distribution Layer — Reference Injection
 * Append-only reference injection for connector artifacts.
 */

import { buildReferenceBlock, buildCompactReference, buildMachineReference } from './block'
import type { ExecutionEventReference } from './block'

export type ReferenceMode = 'off' | 'compact' | 'full'

export interface ReferenceInjectionParams {
  event: ExecutionEventReference
  mode: ReferenceMode
  allowPreFinal: boolean
  currentFinality: 'soft' | 'firm' | 'irreversible'
}

/**
 * Check if reference should be injected.
 */
export function shouldInjectReference(params: ReferenceInjectionParams): boolean {
  if (params.mode === 'off') return false
  if (!params.allowPreFinal && params.currentFinality === 'soft') return false
  return true
}

/**
 * Build reference text based on mode.
 */
export function buildReferenceText(params: ReferenceInjectionParams): string {
  if (params.mode === 'off') return ''
  if (params.mode === 'compact') {
    return '\n\n' + buildCompactReference(params.event)
  }
  return '\n\n' + buildReferenceBlock(params.event)
}

/**
 * Append reference to Slack message (end of text).
 */
export function appendToSlackMessage(
  originalText: string,
  params: ReferenceInjectionParams
): string {
  if (!shouldInjectReference(params)) return originalText
  return originalText + buildReferenceText(params)
}

/**
 * Append reference to Jira comment (end of body).
 */
export function appendToJiraComment(
  originalBody: string,
  params: ReferenceInjectionParams
): string {
  if (!shouldInjectReference(params)) return originalBody
  return originalBody + buildReferenceText(params)
}

/**
 * Append reference to Zendesk internal note (end of body).
 */
export function appendToZendeskNote(
  originalBody: string,
  params: ReferenceInjectionParams
): string {
  if (!shouldInjectReference(params)) return originalBody
  return originalBody + buildReferenceText(params)
}

/**
 * Append reference to Salesforce CaseComment (end of body).
 */
export function appendToSalesforceComment(
  originalBody: string,
  params: ReferenceInjectionParams
): string {
  if (!shouldInjectReference(params)) return originalBody
  return originalBody + buildReferenceText(params)
}

/**
 * Append reference to Google email footer.
 */
export function appendToGoogleEmail(
  originalBody: string,
  params: ReferenceInjectionParams
): string {
  if (!shouldInjectReference(params)) return originalBody
  const ref = params.mode === 'compact' ? buildMachineReference(params.event) : buildReferenceText(params)
  return originalBody + '\n\n---\n' + ref
}

/**
 * Append reference to Microsoft Teams reply (end of message).
 */
export function appendToTeamsMessage(
  originalText: string,
  params: ReferenceInjectionParams
): string {
  if (!shouldInjectReference(params)) return originalText
  return originalText + buildReferenceText(params)
}

/**
 * Add reference to Stripe metadata (metadata only, no text modification).
 */
export function addToStripeMetadata(
  originalMetadata: Record<string, string>,
  params: ReferenceInjectionParams
): Record<string, string> {
  if (!shouldInjectReference(params)) return originalMetadata
  return {
    ...originalMetadata,
    executionos_reference: buildMachineReference(params.event),
  }
}

/**
 * Add reference to Okta profile note (note only, no profile modification).
 */
export function appendToOktaNote(
  originalNote: string,
  params: ReferenceInjectionParams
): string {
  if (!shouldInjectReference(params)) return originalNote
  return originalNote + '\n\n' + buildReferenceText(params)
}
