/**
 * System Emitters — Post references to external systems
 */

import { emitToSlack } from './slack.js'
import { emitToJira } from './jira.js'
import { emitToZendesk } from './zendesk.js'
import { emitToSalesforce } from './salesforce.js'

export async function emitToSystem(system, destination, payload) {
  switch (system.toLowerCase()) {
    case 'slack':
      return await emitToSlack(destination, payload)
    case 'jira':
      return await emitToJira(destination, payload)
    case 'zendesk':
      return await emitToZendesk(destination, payload)
    case 'salesforce':
      return await emitToSalesforce(destination, payload)
    default:
      throw new Error(`Unknown system: ${system}`)
  }
}
