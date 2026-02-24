/**
 * Salesforce Emitter — Add CaseComment with reference
 */

import fetch from 'node-fetch'

const SALESFORCE_BASE_URL = process.env.SALESFORCE_BASE_URL || process.env.DESTINATION
const SALESFORCE_TOKEN = process.env.SALESFORCE_TOKEN || process.env.SYSTEM_AUTH

export async function emitToSalesforce(caseId, payload) {
  if (!SALESFORCE_BASE_URL || !SALESFORCE_TOKEN) {
    throw new Error('SALESFORCE_BASE_URL and SALESFORCE_TOKEN required')
  }

  const body = `Execution reference: ${payload.summary}\nVerify: ${payload.verifyUrl}`

  const res = await fetch(`${SALESFORCE_BASE_URL}/services/data/v57.0/sobjects/CaseComment`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${SALESFORCE_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      ParentId: caseId,
      CommentBody: body,
      IsPublished: false, // Internal
    }),
  })

  if (!res.ok) {
    throw new Error(`Salesforce API error: ${res.status}`)
  }

  return { ok: true }
}
