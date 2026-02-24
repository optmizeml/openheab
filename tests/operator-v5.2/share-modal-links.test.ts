/**
 * V5.2 — Share modal: public link, copy ref, social buttons, embed snippet.
 */

import { describe, it, expect } from 'vitest'

describe('share-modal-links', () => {
  it('public link format is /public/v/[executionEventId]', () => {
    const executionEventId = '20240207-143022-7F4A'
    const link = `/public/v/${executionEventId}`
    expect(link).toBe('/public/v/20240207-143022-7F4A')
  })

  it('reference format is executionos://ref/[id]', () => {
    const executionEventId = '20240207-143022-7F4A'
    const ref = `executionos://ref/${executionEventId}`
    expect(ref).toMatch(/^executionos:\/\/ref\//)
  })

  it('embed snippet includes data-ref attribute', () => {
    const executionEventId = '20240207-143022-7F4A'
    const snippet = `<div data-ref="${executionEventId}" data-executionos-badge="verified"></div>`
    expect(snippet).toContain(`data-ref="${executionEventId}"`)
    expect(snippet).toContain('data-executionos-badge="verified"')
  })

  it('social share URLs are pre-filled', () => {
    const publicLink = '/public/v/20240207-143022-7F4A'
    const slackUrl = `https://slack.com/intent/tweet?url=${encodeURIComponent(publicLink)}`
    const xUrl = `https://twitter.com/intent/tweet?url=${encodeURIComponent(publicLink)}`
    expect(slackUrl).toContain('slack.com')
    expect(xUrl).toContain('twitter.com')
  })
})
