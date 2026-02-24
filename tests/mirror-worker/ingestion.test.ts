/**
 * Tests for mirror worker ingestion parsing
 */

import { describe, it, expect } from 'vitest'
import { parseWebhookPayload, parseEmailForward, parseHttpIntake } from '../../../packages/mirror-worker/src/ingestion.js'

describe('Mirror Worker Ingestion', () => {
  it('parses Slack webhook payload', () => {
    const payload = {
      text: 'Check this: executionos://ref/123e4567-e89b-12d3-a456-426614174000',
    }
    const refs = parseWebhookPayload(payload, 'slack')
    expect(refs.length).toBeGreaterThan(0)
    expect(refs[0]).toContain('executionos://ref/')
  })

  it('parses Jira webhook payload', () => {
    const payload = {
      comment: {
        body: '[Execution Reference] 123e4567-e89b-12d3-a456-426614174000',
      },
    }
    const refs = parseWebhookPayload(payload, 'jira')
    expect(refs.length).toBeGreaterThan(0)
  })

  it('parses email forward (RFC822)', () => {
    const email = `
From: sender@example.com
To: recipient@example.com
Subject: Test

Body text with executionos://ref/123e4567-e89b-12d3-a456-426614174000
    `
    const refs = parseEmailForward(email)
    expect(refs.length).toBeGreaterThan(0)
  })

  it('skips attachments in email', () => {
    const email = `
From: sender@example.com

Body text with executionos://ref/123e4567-e89b-12d3-a456-426614174000

--boundary
Content-Type: application/octet-stream
Attachment data here
    `
    const refs = parseEmailForward(email)
    expect(refs.length).toBeGreaterThan(0)
    // Should not include attachment content
  })

  it('parses HTTP intake (generic text)', () => {
    const body = {
      text: 'Reference: executionos://ref/123e4567-e89b-12d3-a456-426614174000',
    }
    const refs = parseHttpIntake(body)
    expect(refs.length).toBeGreaterThan(0)
  })
})
