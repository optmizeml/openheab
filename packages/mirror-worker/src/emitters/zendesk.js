/**
 * Zendesk Emitter — Add internal note with reference
 */

import fetch from 'node-fetch'

const ZENDESK_BASE_URL = process.env.ZENDESK_BASE_URL || process.env.DESTINATION
const ZENDESK_EMAIL = process.env.ZENDESK_EMAIL
const ZENDESK_TOKEN = process.env.ZENDESK_TOKEN || process.env.SYSTEM_AUTH

export async function emitToZendesk(ticketId, payload) {
  if (!ZENDESK_BASE_URL || !ZENDESK_EMAIL || !ZENDESK_TOKEN) {
    throw new Error('ZENDESK_BASE_URL, ZENDESK_EMAIL, and ZENDESK_TOKEN required')
  }

  const body = `Execution reference: ${payload.summary}\nVerify: ${payload.verifyUrl}`

  const res = await fetch(`${ZENDESK_BASE_URL}/api/v2/tickets/${ticketId}.json`, {
    method: 'PUT',
    headers: {
      'Authorization': `Basic ${Buffer.from(`${ZENDESK_EMAIL}/token:${ZENDESK_TOKEN}`).toString('base64')}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      ticket: {
        comment: {
          body,
          public: false, // Internal note
        },
      },
    }),
  })

  if (!res.ok) {
    throw new Error(`Zendesk API error: ${res.status}`)
  }

  return { ok: true }
}
