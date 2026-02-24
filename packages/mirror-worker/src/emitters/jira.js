/**
 * Jira Emitter — Add comment with reference
 */

import fetch from 'node-fetch'

const JIRA_BASE_URL = process.env.JIRA_BASE_URL || process.env.DESTINATION
const JIRA_EMAIL = process.env.JIRA_EMAIL
const JIRA_TOKEN = process.env.JIRA_TOKEN || process.env.SYSTEM_AUTH

export async function emitToJira(issueKey, payload) {
  if (!JIRA_BASE_URL || !JIRA_EMAIL || !JIRA_TOKEN) {
    throw new Error('JIRA_BASE_URL, JIRA_EMAIL, and JIRA_TOKEN required')
  }

  const body = `Execution reference: ${payload.summary}\nVerify: ${payload.verifyUrl}`

  const res = await fetch(`${JIRA_BASE_URL}/rest/api/3/issue/${issueKey}/comment`, {
    method: 'POST',
    headers: {
      'Authorization': `Basic ${Buffer.from(`${JIRA_EMAIL}:${JIRA_TOKEN}`).toString('base64')}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ body: { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text: body }] }] } }),
  })

  if (!res.ok) {
    throw new Error(`Jira API error: ${res.status}`)
  }

  return { ok: true }
}
