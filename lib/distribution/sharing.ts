/**
 * PHASE 2: Contextual Sharing
 * 
 * Generate prewritten neutral messages for:
 * - Email forward
 * - Receipt reply
 * - Support ticket reply
 */

import { IncidentPage } from './incident-pages'

/**
 * Generate email forward text
 */
export function generateEmailForwardText(incident: IncidentPage): string {
  return `This was automatically handled by ExecutionOS.

${incident.generalizedDescription}

See how it was confirmed: ${getIncidentUrl(incident.publicToken)}`
}

/**
 * Generate receipt reply text
 */
export function generateReceiptReplyText(incident: IncidentPage): string {
  return `This charge was prevented automatically by ExecutionOS before it occurred.

${incident.generalizedDescription}

More details: ${getIncidentUrl(incident.publicToken)}`
}

/**
 * Generate support ticket reply text
 */
export function generateSupportReplyText(incident: IncidentPage): string {
  return `This issue was already handled automatically by ExecutionOS.

${incident.generalizedDescription}

Proof: ${getIncidentUrl(incident.publicToken)}`
}

/**
 * Get incident URL
 */
function getIncidentUrl(token: string): string {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://executionos.com'
  return `${baseUrl}/prevented/${token}`
}

/**
 * Get sharing options for incident
 */
export function getSharingOptions(incident: IncidentPage): Array<{
  type: 'email' | 'receipt' | 'support'
  label: string
  text: string
}> {
  return [
    {
      type: 'email',
      label: 'Email forward text',
      text: generateEmailForwardText(incident),
    },
    {
      type: 'receipt',
      label: 'Receipt reply text',
      text: generateReceiptReplyText(incident),
    },
    {
      type: 'support',
      label: 'Support ticket reply',
      text: generateSupportReplyText(incident),
    },
  ]
}
