/**
 * Mirror Worker v2 — Ingestion Sources
 * Webhook, email forward, HTTP intake
 */

import { extractReferenceBlocks } from './reference-parser.js'

/**
 * Parse webhook payload (Slack/Jira/Zendesk/Salesforce)
 */
export function parseWebhookPayload(payload, system) {
  const refs = []
  
  // Extract text from common webhook formats
  let text = ''
  if (typeof payload === 'string') {
    text = payload
  } else if (payload.text) {
    text = payload.text
  } else if (payload.body) {
    text = payload.body
  } else if (payload.message) {
    text = payload.message.text || payload.message.body || ''
  } else if (payload.comment) {
    text = payload.comment.body || payload.comment.text || ''
  } else {
    text = JSON.stringify(payload)
  }
  
  return extractReferenceBlocks(text)
}

/**
 * Parse email forward (RFC822 visible text only, no attachments)
 */
export function parseEmailForward(emailText) {
  // Extract visible text body (skip headers, skip attachments)
  const lines = emailText.split('\n')
  let inBody = false
  let bodyLines = []
  
  for (const line of lines) {
    if (line.trim() === '' && !inBody) {
      inBody = true
      continue
    }
    if (inBody) {
      // Stop at attachment markers
      if (line.match(/^--[a-zA-Z0-9_-]+$/)) break
      if (line.startsWith('Content-Type:') && line.includes('attachment')) break
      bodyLines.push(line)
    }
  }
  
  const bodyText = bodyLines.join('\n')
  return extractReferenceBlocks(bodyText)
}

/**
 * Parse HTTP intake (generic text snippet)
 */
export function parseHttpIntake(body) {
  let text = ''
  if (typeof body === 'string') {
    text = body
  } else if (body.text) {
    text = body.text
  } else if (body.content) {
    text = body.content
  } else {
    text = JSON.stringify(body)
  }
  
  return extractReferenceBlocks(text)
}
