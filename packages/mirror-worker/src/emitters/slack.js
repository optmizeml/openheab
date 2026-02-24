/**
 * Slack Emitter — Post reference as thread reply
 */

import fetch from 'node-fetch'

const SLACK_TOKEN = process.env.SLACK_TOKEN || process.env.SYSTEM_AUTH

export async function emitToSlack(channel, payload) {
  if (!SLACK_TOKEN) {
    throw new Error('SLACK_TOKEN or SYSTEM_AUTH required')
  }

  // Use text if provided (echo mode), otherwise construct from summary
  const text = payload.text || `Execution reference: ${payload.summary || 'N/A'}\nVerify: ${payload.verifyUrl}`

  // Include mirror headers if provided
  const headers: Record<string, string> = {
    'Authorization': `Bearer ${SLACK_TOKEN}`,
    'Content-Type': 'application/json',
  }
  if (payload.headers) {
    Object.assign(headers, payload.headers)
  }

  const res = await fetch('https://slack.com/api/chat.postMessage', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      channel,
      text,
      unfurl_links: false,
    }),
  })

  if (!res.ok) {
    throw new Error(`Slack API error: ${res.status}`)
  }

  const data = await res.json()
  if (!data.ok) {
    throw new Error(`Slack API error: ${data.error}`)
  }

  return { ok: true, ts: data.ts }
}
